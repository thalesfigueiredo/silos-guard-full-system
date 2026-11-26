# Silos Guard

Monitoramento de silos de grãos com ESP32-S3, MQTT e painel web. Trabalho de conclusão da
pós-graduação em IoT do IFSP Câmpus Catanduva (Time 08).

**Autores:** Thales Figueiredo (backend e painel) e Flatelo Araújo (firmware e hardware).

A placa mede temperatura, umidade, luminosidade, nível e fumaça (MQ-2) dentro do silo, aciona
LED, buzzer e display OLED localmente e envia as leituras por MQTT. O backend grava tudo no
PostgreSQL, aplica as regras de alerta e o painel mostra dashboard, histórico, alertas e relatórios.

```
ESP32-S3 + sensores ──MQTT──► Mosquitto ◄──MQTT── Backend (Node/Express) ──► PostgreSQL
                                                         ▲
                                              Painel React ──REST/JWT──┘
```

## Estrutura

```
backend/      API REST + cliente MQTT (Node.js, TypeScript, Express, Sequelize, PostgreSQL)
frontend/     Painel web (React, TypeScript, Vite)
firmware/     Sketch Arduino do ESP32-S3 (MQTT) e guia da placa
mosquitto/    Configuração do broker (ACL) e scripts que criam os usuários
docs/         API, protocolo MQTT, coleção do Insomnia e documentos do trabalho (docs/entrega)
docker-compose.yml   PostgreSQL 16 e Mosquitto 2
```

## Requisitos

- Node.js 18 ou 20 e npm
- Docker e Docker Compose (PostgreSQL e Mosquitto)
- Arduino IDE 2.x para gravar a placa
- Insomnia ou Postman (opcional, para testar a API)

## Como rodar

### 1. Banco e broker (Docker)

```bash
docker compose up -d
```

Sobe o PostgreSQL (porta 5432, banco `silos_guard`) e o Mosquitto (porta 1883). Na primeira subida, um
contêiner auxiliar cria o arquivo `mosquitto/config/passwd` com os usuários `silosguard-backend` e
`silosguard-device` (senhas de desenvolvimento `silosguard-backend-dev` e `silosguard-device-dev`). Para
usar outras senhas, defina `MQTT_BACKEND_PASSWORD` e `MQTT_DEVICE_PASSWORD` no ambiente antes do
primeiro `up` (ou apague o `passwd` e suba de novo). O `passwd` fica fora do Git.

Alternativa manual: `./mosquitto/criar-usuarios.sh SENHA_BACKEND SENHA_PLACAS` (ou o `.ps1` no Windows).

**Já tem um Mosquitto instalado no computador (por exemplo, como serviço do Windows)?** Não use o do
Docker: suba só o banco com `docker compose up -d postgres`, crie o usuário e a senha no seu broker e
aponte `MQTT_URL`, `MQTT_USERNAME` e `MQTT_PASSWORD` (backend) e `MQTT_HOST`, `MQTT_USUARIO` e
`MQTT_SENHA` (firmware) para ele. O backend e a placa precisam poder publicar e assinar em
`silosguard/#`.

### 2. Backend

```bash
cd backend
cp .env.example .env      # ajuste JWT_SECRET e, se mudou, as senhas
npm install
npm run db:migrate
npm run dev               # API em http://localhost:3000
```

Variáveis principais do `.env`:

| Variável | Para que serve |
| --- | --- |
| `DB_*` | acesso ao PostgreSQL |
| `JWT_SECRET` | assinatura dos tokens do painel (troque em produção) |
| `MQTT_URL` | endereço do broker; vazio desliga o MQTT |
| `MQTT_USERNAME` / `MQTT_PASSWORD` | usuário `silosguard-backend` do broker |
| `SUPERADMIN_EMAIL` / `SUPERADMIN_PASSWORD` | cria (ou promove) o superadmin ao iniciar; a senha é provisória e o painel exige trocá-la no primeiro login |
| `REGISTRATION_OPEN` | `false` fecha o cadastro aberto na tela de login |

Testes e build: `npm run build` (compila para `dist/`) e `npm start`.

### 3. Painel

```bash
cd frontend
npm install
npm run dev               # http://localhost:5173
```

Para apontar para outra API, crie `frontend/.env` com `VITE_API_URL=http://servidor:3000/api`.
Testes: `npm test`. Build: `npm run build`.

### 4. Primeiro acesso

- Com `SUPERADMIN_EMAIL` e `SUPERADMIN_PASSWORD` no `.env`, entre com essa conta, troque a senha
  quando o painel pedir e crie a primeira empresa.
- Sem eles, use **Ainda não tenho conta** na tela de login, depois crie a empresa.
- O menu **Superadmin** (só para o superadmin) lista empresas e usuários, ativa/desativa empresas e
  gera senha provisória para quem esqueceu a senha. Não há recuperação por e-mail: o administrador da
  empresa ou o superadmin faz o reset.

### 5. Cadastrar silo e placa

1. Em **Silos**, cadastre o silo (capacidade, unidade, intervalo de leitura).
2. Em **Dispositivos**, cadastre a placa. O painel mostra o `DeviceKey` e o token **uma única vez**;
   copie na hora. O painel também gera o trecho de configuração para o firmware.
3. Em **Regras de alerta**, defina os limites e escolha se o buzzer toca. Se o MQ-2 estiver ligado,
   marque **Habilitar MQ-2** para o silo.

### 6. Firmware

1. Arduino IDE com o pacote `esp32` (Espressif, 3.x), placa **ESP32S3 Dev Module**.
2. Bibliotecas: PubSubClient, Adafruit SSD1306, Adafruit GFX, DHT sensor library (com Adafruit
   Unified Sensor) e ArduinoJson 7.
3. Abra `firmware/ESP32_Silo_Monitoramento_SilosGuard/ESP32_Silo_Monitoramento_SilosGuard.ino` e
   preencha as constantes do topo: `WIFI_SSID`, `WIFI_SENHA`, `MQTT_HOST` (IP do computador que roda
   o Docker), `MQTT_SENHA` (senha do usuário `silosguard-device`, ou a do seu broker), `DEVICE_KEY` e `DEVICE_TOKEN`.
4. Grave na placa e acompanhe pelo monitor serial a 115200.

Ligações usadas: DHT11 (GPIO4), LDR (GPIO10), potenciômetro de nível (GPIO5), MQ-2 (GPIO2, saída
analógica por divisor 10 kΩ + 15 kΩ), LED RGB (GPIO6, 7 e 15), buzzer (GPIO16) e OLED I2C (SDA 8,
SCL 9). Esquema em `docs/entrega/Silos-Guard-diagrama-ligacoes.png`. Detalhes em
[`firmware/README.md`](firmware/README.md).

## MQTT em uma olhada

Prefixo `silosguard`, um conjunto de tópicos por placa:

| Tópico | Sentido | Conteúdo |
| --- | --- | --- |
| `silosguard/<deviceKey>/readings` | placa → backend | leitura em JSON com o token |
| `silosguard/<deviceKey>/status` | placa → backend | `online` / `offline` (retido, com *last will*) |
| `silosguard/<deviceKey>/config` | backend → placa | intervalo de envio e regras de alerta (retido) |
| `silosguard/<deviceKey>/ack` | backend → placa | resultado de cada leitura |

Protocolo completo: [`docs/MQTT-implementacao.md`](docs/MQTT-implementacao.md).

## API REST

Autenticação por JWT no painel e por `DeviceKey` + token nas rotas de dispositivo (que seguem
disponíveis para testes). Referência: [`docs/API.md`](docs/API.md). Para testar, importe
[`docs/silos-guard-insomnia-collection.json`](docs/silos-guard-insomnia-collection.json) no Insomnia.

## Segurança

- Nenhum segredo vai para o Git: `.env` e `mosquitto/config/passwd` estão no `.gitignore`.
  Os valores do `.env.example` e do `docker-compose.yml` são só para desenvolvimento local; troque
  `JWT_SECRET`, as senhas do banco e as do broker antes de expor fora do seu computador.
- Senhas de usuário ficam com hash bcrypt; o token do dispositivo é guardado só como hash.
- Preencha o firmware com o seu Wi-Fi e token só na sua cópia local; não faça commit disso.

## Atualizando um banco que já existe

Faça backup (`docker exec silos-guard-postgres pg_dump -U silos_guard silos_guard > backup.sql`),
atualize o código e rode `npm run db:migrate` no backend. As migrations só acrescentam; veja
[`docs/ATUALIZACAO-SUPERADMIN.md`](docs/ATUALIZACAO-SUPERADMIN.md) para o caso do superadmin.

## Documentos do trabalho

Em [`docs/entrega/`](docs/entrega/): relatório técnico, documentação técnica, manual de uso, artigo
e diagrama de ligações. Outros registros: [`docs/PAINEL-implementacao.md`](docs/PAINEL-implementacao.md) e
[`docs/CHANGELOG-firmware-integracao.md`](docs/CHANGELOG-firmware-integracao.md).

## Limitações conhecidas

- Sem envio de e-mail: a recuperação de senha é feita pelo administrador ou superadmin.
- O broker de desenvolvimento usa porta 1883 sem TLS e uma conta compartilhada para as placas.
- A calibração do MQ-2 e do LDR depende do ambiente; veja o guia do firmware.
