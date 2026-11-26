# Implementação MQTT: registro técnico

Registro do que foi decidido, construído e testado ao trocar a comunicação da placa
de HTTP REST para MQTT. Serve de base para a documentação final do projeto
(`INSTALACAO.md`, `API.md`, `README.md` e READMEs do firmware ainda descrevem o REST
e serão refeitos depois, ver a seção 11).

## 1. Decisão e escopo

- **MQTT é a comunicação da placa com o sistema**, no backend e no firmware (decisão do Thales).
  Motivo: o termo de abertura aprovado cita MQTT (RF02 e RNF01).
- **O REST continua no backend.** Os endpoints de dispositivo (`POST /api/device-readings`,
  `GET /api/device-config`) seguem funcionando, para testes no Insomnia e como alternativa.
  O firmware novo usa só MQTT.
- **Sem AWS por enquanto.** O broker roda em Docker no computador do Thales; a placa conecta
  por Wi-Fi local. Para migrar depois, basta apontar `MQTT_URL` (backend) e `MQTT_HOST` (firmware)
  para outro broker.
- O backend é **cliente MQTT** e funciona com qualquer broker. O Mosquitto do `docker-compose`
  é o broker de desenvolvimento.

## 2. Arquitetura

```
 ESP32-S3 ──(MQTT, usuário/senha)──► Mosquitto (Docker, porta 1883) ◄──(MQTT)── Backend Node.js ──► PostgreSQL
 (PubSubClient)                                                                  (pacote "mqtt")      ▲
                                                                                                      │
                                                                       Painel React ── REST/JWT ──────┘
```

O painel React não mudou: continua lendo tudo pelo REST. A coluna "Conexão" da tela
Dispositivos agora reflete o estado informado pelo broker.

## 3. Tópicos e mensagens

Prefixo `silosguard` (variável `MQTT_TOPIC_PREFIX` no backend, `MQTT_PREFIXO` no firmware).

| Tópico | Sentido | QoS / retida | Conteúdo |
| --- | --- | --- | --- |
| `silosguard/<deviceKey>/readings` | placa → backend | 0 (limite do PubSubClient) / não | leitura dos sensores, com o token |
| `silosguard/<deviceKey>/status` | placa → backend | 1 / **retida** | `online` ao conectar; `offline` é o *last will* publicado pelo broker |
| `silosguard/<deviceKey>/config` | backend → placa | 1 / **retida** | intervalo de envio e regras de alerta |
| `silosguard/<deviceKey>/ack` | backend → placa | 1 / não | resultado do processamento de cada leitura |

Leitura (placa → backend):

```json
{"token":"<64 hex>","seq":987654321,"temperature":27.4,"humidity":13.8,"luminosity":1820,"level":62.3,"smoke":410}
```

- Qualquer sensor ausente vai como `null`. Mesmas regras de validação do REST (umidade e nível de 0 a 100).
- `seq` é um número crescente por placa, começando num valor aleatório a cada boot. O backend
  ignora um `seq` igual ao último aceito daquele dispositivo (reenvio) e responde `duplicate:true`.

Configuração (backend → placa), mesmo JSON do `GET /api/device-config`:

```json
{"siloId":1,"siloName":"Silo 1","readingIntervalSeconds":300,
 "sensors":{"smoke":false},
 "rules":[{"metric":"temperature","condition":"greater_than","threshold":40,"severity":"critical","buzzer":true}]}
```

`rules` traz as **regras de alerta ativas do silo** (ver a seção 12). Cada regra tem `buzzer` (a placa só apita se alguma regra disparada tiver `buzzer:true`; sem o campo, só as críticas apitam). `sensors` diz quais sensores de gás estão habilitados no painel para este silo; a placa não lê o desabilitado (o campo vai `null` na leitura) e guarda a escolha na memória.

Ack (backend → placa):

```json
{"ok":true,"seq":987654321,"readingId":42}
{"ok":false,"seq":987654321,"code":401,"message":"DeviceKey ou token inválido."}
{"ok":false,"seq":987654321,"code":400,"message":"A umidade deve estar entre 0 e 100."}
```

## 4. Autenticação e segurança (duas camadas)

1. **Broker**: duas contas, com permissões por tópico no arquivo `acl`.
   - `silosguard-backend`: lê `readings` e `status`; escreve `config`, `ack` e `status` (para limpar o retido).
   - `silosguard-device` (compartilhada por todas as placas): escreve `readings` e `status`; lê `config` e `ack`.
2. **Backend**: cada mensagem de leitura traz o `token` da placa, validado contra o hash bcrypt
   do dispositivo (o mesmo token do REST). Dispositivo inativo ou apagado é recusado na hora.
   O resultado do bcrypt fica em cache por 5 minutos (chave inclui o hash salvo, então regenerar
   o token invalida o cache), porque a placa se autentica a cada mensagem.

Observações sobre o desenho:

- Vazar a senha do broker **não** permite injetar leituras: falta o token de um dispositivo válido.
- O ack de recusa é genérico ("DeviceKey ou token inválido.") para não revelar quais `deviceKey` existem;
  o motivo exato só aparece no log do backend.
- O token **não** vai em mensagens retidas (por isso o `status` e o last will não levam token).
- Mensagens maiores que 4096 bytes são descartadas pelo backend.

## 5. Presença online (last will)

- A placa conecta com *last will* `offline` (retido) em `.../status` e publica `online` (retido) ao conectar.
  O broker publica o `offline` sozinho quando a conexão cai (imediato se o socket fechar; em até ~45 s
  se a placa simplesmente sumir, com keep-alive de 30 s).
- O backend grava em `devices.mqtt_connected` e `devices.mqtt_status_at` (migration
  `20261006000000-add-device-mqtt-status.js`).
- Regra de "online" (`isDeviceOnline`): se o dispositivo **já reportou status por MQTT**
  (`mqtt_status_at` preenchido), vale `mqtt_connected`. Caso contrário (nunca usou MQTT, ex.: só REST),
  continua a regra antiga: último contato dentro de 3 intervalos de leitura (mínimo de 2 minutos).
- Mensagens do mesmo dispositivo são processadas em fila, na ordem (evita um `offline` ser gravado
  antes de um `online` anterior).
- Leituras **não** marcam o dispositivo como conectado, de propósito (uma leitura atrasada poderia
  desfazer um `offline` recém-gravado).

## 6. Fluxos

**Placa liga**: conecta no Wi-Fi → conecta no broker (usuário/senha, last will) → assina `config` e `ack`
→ publica `online` → o backend recebe, marca online e publica a `config` (retida) → a placa aplica o intervalo
e intervalo → publica a primeira leitura.

**Leitura**: placa publica em `readings` → backend valida o token, grava, avalia as regras de alerta
(mesmo código do REST) → responde no `ack`. Sem ack em 10 s a placa marca "sem ack" e tenta de novo em 30 s
com uma leitura nova.

**Alarme crítico novo**: a placa envia na hora, sem esperar o intervalo (mínimo de 5 s entre envios).

**Painel altera o silo** (intervalo) **ou uma regra de alerta** (criar, alterar, ativar/desativar, excluir):
o backend publica a nova `config` retida para os dispositivos ativos do silo; a placa aplica sem reiniciar.

**Dispositivo removido no painel**: o backend apaga as mensagens retidas (`config` e `status`) do dispositivo.

**Broker reinicia**: o backend reconecta sozinho (a cada 5 s) e reassina; as placas reconectam e republicam `online`.

## 7. Arquivos

Backend (`backend/src`):

- `integrations/mqtt/mqtt.service.ts`: conexão, assinatura, tratamento de leituras e status, publicação de config e ack.
- `integrations/mqtt/mqtt.topics.ts`: montagem e interpretação dos tópicos.
- `modules/devices/device-auth.service.ts`: autenticação do dispositivo (com cache), usada pelo REST e pelo MQTT.
- `modules/devices/device-reading.service.ts`: validação e gravação da leitura, usadas pelo REST e pelo MQTT.
- `modules/devices/device-reading.controller.ts` e `middlewares/device-auth.middleware.ts`: passaram a usar os serviços acima.
- `modules/devices/device.model.ts` + migration: campos de presença MQTT.
- `modules/devices/device.service.ts`: `isDeviceOnline` com a regra do MQTT; remoção limpa os tópicos retidos.
- `modules/devices/device.controller.ts`, `modules/dashboard/dashboard.service.ts`: usam a nova assinatura de `isDeviceOnline`.
- `modules/silos/silo.service.ts`: ao atualizar o silo, publica a config por MQTT.
- `config/env.ts`, `server.ts`: variáveis `MQTT_*` e inicialização.
- Dependência nova: `mqtt` (5.x).

Infraestrutura:

- `docker-compose.yml`: serviço `mosquitto` (imagem `eclipse-mosquitto:2`, porta 1883, volume de dados).
- `mosquitto/config/mosquitto.conf` e `mosquitto/config/acl`.
- `mosquitto/criar-usuarios.ps1` e `.sh`: criam `mosquitto/config/passwd` com `mosquitto_passwd` (via Docker).
  O `passwd` está no `.gitignore`.

Firmware: `firmware/ESP32_Silo_Monitoramento_SilosGuard/ESP32_Silo_Monitoramento_SilosGuard.ino` (substitui a versão REST).

## 8. Configuração

Backend (`backend/.env`, já com valores de desenvolvimento no `.env.example`):

| Variável | Padrão | Observação |
| --- | --- | --- |
| `MQTT_URL` | vazio | vazio desativa o MQTT (ex.: `mqtt://localhost:1883`) |
| `MQTT_USERNAME` / `MQTT_PASSWORD` | `silosguard-backend` / `silosguard-backend-dev` | conta do backend no broker |
| `MQTT_TOPIC_PREFIX` | `silosguard` | tem que ser igual no firmware |
| `MQTT_CLIENT_ID` | `silosguard-backend` | opcional |

Firmware (constantes no topo do `.ino`): `WIFI_SSID`, `WIFI_SENHA`, `MQTT_HOST` (IP do computador),
`MQTT_PORTA`, `MQTT_USUARIO` (`silosguard-device`), `MQTT_SENHA`, `MQTT_PREFIXO`, `DEVICE_KEY`, `DEVICE_TOKEN`.
Opções de hardware (`USAR_MQ2`, `NIVEL_MODO`, `LED_ANODO_COMUM`, `BUZZER_ATIVO`, `LUZ_INVERTIDA`) não mudaram.

## 9. Como subir (Windows)

1. `cd mosquitto` e `.\criar-usuarios.ps1` (uma vez; aceita `-BackendPassword` e `-DevicePassword`).
   As senhas padrão são só de desenvolvimento.
2. Na raiz: `docker compose up -d` (sobe Postgres e Mosquitto).
3. `cd backend`, `npm install`, `npm run db:migrate` (aplica a migration nova), `npm run dev`.
   No log deve aparecer `[MQTT] Conectado ao broker` e `[MQTT] Assinando silosguard/+/readings e silosguard/+/status`.
4. Liberar a porta **1883** no firewall do Windows (rede privada), além da 3000:
   `New-NetFirewallRule -DisplayName "Silos Guard MQTT" -Direction Inbound -Protocol TCP -LocalPort 1883 -Action Allow -Profile Private`
5. Cadastrar o dispositivo no painel e copiar `deviceKey` e token para o firmware, junto com o IP do computador em `MQTT_HOST`.
6. Para espiar o tráfego:
   `docker exec -it silos-guard-mosquitto mosquitto_sub -u silosguard-backend -P <senha> -t "silosguard/#" -v`

## 10. Verificação

**Teste de ponta a ponta** (30 verificações, todas passaram): Postgres 16 real (embutido), migrations reais,
**Mosquitto 2.0.18 real** com o `mosquitto.conf` e o `acl` do projeto e o `passwd` gerado pelo mesmo comando
do script, backend compilado, e uma "placa" simulada seguindo o protocolo do firmware.
Cobriu: senha errada recusada; permissões por tópico (placa não sobrescreve a config e não recebe leituras);
config enviada ao receber `online`; config como mensagem retida; painel mostra online; leitura gravada com os
valores certos; regra de alerta avaliada; reenvio por `seq` sem duplicar; token errado (ack 401, nada gravado);
valor fora da faixa (ack 400); JSON inválido (ack 400); sensores `null`; mudança do silo no painel chegando à
placa; REST continuando a funcionar; queda abrupta virando offline pelo last will; reconexão; broker
reiniciado com o backend reconectando e reassinando; remoção do dispositivo limpando o broker e recusando novas leituras.

Também: `tsc --noEmit` limpo no backend; firmware verificado (tipos e sintaxe) contra o cabeçalho real do
PubSubClient e o ArduinoJson real, em todas as combinações de opções.

**Não foi testado:**
- A imagem Docker do Mosquitto e o `docker-compose.yml` (usei o binário do Mosquitto com a mesma configuração).
- Os scripts `criar-usuarios.ps1` e `.sh` (executei os mesmos comandos `mosquitto_passwd`).
- O firmware em hardware real: conexão Wi-Fi, comportamento do PubSubClient na placa, OLED e sensores.
- TLS (não há; o tráfego é em texto puro).

## 11. Pontos em aberto e riscos conhecidos

- **QoS 0 nas leituras**: o PubSubClient só publica com QoS 0. A garantia vem do ack da aplicação
  (sem ack, a placa tenta de novo em 30 s com uma leitura nova). O `seq` evita duplicar se um dia a
  mesma leitura for reenviada.
- **Conta compartilhada das placas**: quem conhecer a senha do broker e um `deviceKey` consegue forjar
  `online`/`offline` desse dispositivo (não consegue gravar leituras sem o token). Para produto, o ideal é uma
  conta por placa (ou plugin de autenticação do broker).
- **Sem TLS**: usuário, senha e token trafegam em texto na rede local. Ao sair do computador (AWS), usar TLS (porta 8883).
- **Banco exposto à rede**: o `docker-compose` publica a porta 5432 para a rede toda com a senha de
  desenvolvimento. Sugestão: `"127.0.0.1:5432:5432"`. Não alterei.
- **Dispositivo que alterna entre MQTT e REST**: depois do primeiro status MQTT, o "online" passa a ser decidido
  pelo broker. Uma placa que volte a usar só REST aparecerá offline.
- **Cache de token** em memória (5 min): vale por instância do backend.
- **Limites de alarme** do firmware continuam sendo valores de demonstração a definir pelo grupo.
- Nível do silo: com a remoção do HC-SR04 e do jumper (GPIO40), o nível vem sempre do potenciômetro (GPIO5);
  o campo `levelSource` não existe.
- Gases: `smoke` (MQ-2, GPIO2) é leitura bruta 0-4095, sem calibração em ppm. Nos 2 primeiros
  minutos depois de ligar a placa manda `null` nesse campo e as regras de fumaça não são avaliadas (aquecimento).
  Limites padrão do firmware: alerta ≥ 1800, alarme ≥ 2500 (ajuste nas Regras de alerta depois de ver o ar limpo).

### Documentação a atualizar depois

- `README.md` (arquitetura) e `docs/INSTALACAO.md` (passo a passo com broker, usuários, firewall 1883).
- `docs/API.md`: acrescentar a seção MQTT (tópicos, payloads, ack) e o campo `online`.
- `docs/CHANGELOG-firmware-integracao.md` e a coleção do Insomnia (o MQTT não entra no Insomnia; cobrir só o REST).
- `firmware/README.md` e o projeto de ligações (acrescentar as constantes MQTT do firmware).
- Relatório do TCC: comparação REST × MQTT, diagrama de arquitetura, plano de teste (seção 10).

## 12. Regras de alerta na placa (limites do alarme vindos do painel)

As **Regras de alerta** cadastradas no painel são a única fonte dos limites. A placa recebe as regras ativas do
próprio silo dentro da mensagem `config` e as usa no alarme local; antes, os limites eram constantes do firmware.

- **Backend** (`modules/devices/device-config.service.ts`): `buildDeviceConfig(siloId)` monta a configuração
  (calibração + regras ativas) e é usada tanto pelo MQTT quanto pelo `GET /api/device-config`. Criar, alterar,
  desativar ou excluir uma regra chama `publishSiloConfig` (`modules/alert-rules/alert-rule.service.ts`).
- **Limites de tamanho**: no máximo **16 regras** por placa, das mais graves para as menos graves (crítica,
  atenção, informativa). A mensagem tem teto de **1900 bytes**: se passar, o backend omite primeiro o nome do silo
  e depois as regras menos graves. O buffer MQTT da placa é de **2048 bytes** (antes 768). Pior caso medido:
  1814 bytes (nome de silo longo + 16 regras de texto comprido).
- **Mesma lógica do backend**: cada regra compara uma medida com um limite; `maior que` e `menor que` são
  estritos. Gravidade **crítica = ALARME** (LED vermelho + buzzer), **atenção = ALERTA** (LED âmbar),
  **informativa = não muda o estado**. Temperatura, umidade e nível são comparados já arredondados a 1 casa
  decimal (como são enviados), para a placa e o painel decidirem igual. Sensor sem leitura válida não tem suas
  regras avaliadas (sem alarme falso).
- **Sem regras ativas no silo**: a placa usa os **limites padrão do firmware** (seção 3 do `.ino`), que são as
  mesmas constantes de antes. Escolha deliberada: uma placa sem regras continua protegendo, em vez de ficar muda.
- **Memória da placa** (`Preferences`/NVS): as últimas regras recebidas são gravadas (só se mudaram, para poupar
  a flash). Ao ligar sem rede, a placa já alarma com elas. Lista vazia no painel limpa a memória e volta ao padrão.
- **OLED** (terceira tela): `Reg:pad` = limites padrão; `Reg:n` = n regras do painel; `Reg:n*` = últimas regras
  guardadas na memória (ainda sem configuração nova desde que ligou).
- **Compatibilidade**: configuração sem a chave `rules` (backend antigo) não altera as regras em uso; itens
  inválidos (métrica, condição, gravidade ou limite) são ignorados.

### Verificação

- **Ponta a ponta** (Mosquitto, Postgres e backend reais), 15 verificações: lista vazia sem regras; regra criada,
  alterada, desativada, reativada e excluída chegando à placa; ordem por gravidade; regra criada já desativada
  não vai; regra de outro silo ou de outra empresa não vai; placa que liga depois recebe as regras (retida); REST
  igual ao MQTT; corte em 16 regras sem perder as críticas; tamanho dentro do limite, inclusive no pior caso.
- **Firmware executado no computador** (o código real da `.ino`, com o hardware simulado), alimentado com a
  **mensagem real capturada do broker**: 40 verificações, entre elas limites padrão iguais ao comportamento
  anterior, comparações estritas, arredondamento igual ao do envio, sensor indisponível, regra informativa,
  gravação e releitura da memória (reinício), lista vazia, itens inválidos, corte em 16 e mensagem de ~1,8 KB.
  Checagem de mutação (quebrar de propósito 4 regras): os testes detectaram as 4.

**Não verificado**: o comportamento em placa real (gravação na flash, tempo de processamento da mensagem de
~1,8 KB no ESP32, a tela do OLED com a linha `Reg:`), e o `Preferences` real (simulado em memória nos testes).
