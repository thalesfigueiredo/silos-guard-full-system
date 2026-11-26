# Painel: registro técnico do bloco "bater com a proposta"

Registro do que foi construído no painel (backend e frontend) para cumprir as exigências do termo de
abertura que estavam faltando. Serve de base para a documentação final. Como o `MQTT-implementacao.md`,
os documentos antigos (`INSTALACAO.md`, `API.md`, `README.md`) ainda não foram atualizados.

## 1. Exigências do termo e o que foi feito

| Exigência | O que foi feito |
| --- | --- |
| RF03 / critério 2: gráficos de linha do histórico de 24 h | Página Sensores com 5 gráficos (temperatura, umidade, nível, luminosidade e fumaça) e seletor de período (1 h, 6 h, 24 h), alimentados por um endpoint de histórico em faixas de tempo |
| RF02: painel atualiza assim que a placa envia | Atualização automática (consulta periódica): 3 s no Dashboard, em Alertas e em Sensores, 5 s em Silos e Dispositivos |
| RF04: notificação no instante do evento crítico | Aviso na tela (canto superior direito) quando surge um alerta novo, contador no menu Alertas e no título da aba |
| RF05: tempo fora da faixa ideal | Endpoint `GET /api/alerts/out-of-range` e exibição por silo no Dashboard |
| RNF02: Seguro/Crítico em 3 s | Faixa grande no topo do Dashboard (SEGURO, ATENÇÃO, CRÍTICO ou SEM DADOS) |
| Configurar limites pelo painel | Tela Regras de alerta (somente admin) |

## 2. Backend

Novos endpoints (todos exigem login e filtram pela empresa do usuário; silo de outra empresa devolve 404):

- `GET /api/sensor-readings/silo/:siloId/history?hours=24&points=240`
  Devolve a **média das leituras em faixas de tempo**, no máximo ~`points` pontos, qualquer que seja o número
  de leituras. `hours` de 1 a 720 (padrão 24); `points` de 30 a 600 (padrão 240); fora disso, 400.
  A faixa é escolhida entre passos redondos (10, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200 s): 1 h usa 30 s,
  6 h usa 120 s, 24 h usa 600 s, 7 dias usa 3600 s. Sensor sem dado na faixa vem `null`.
  Resposta: `{ siloId, hours, from, to, bucketSeconds, points: [{ t, temperature, humidity, luminosity, level, smoke, samples }] }`.
- `GET /api/sensor-readings/silo/:siloId/recent?limit=15`
  Últimas leituras, **da mais nova para a mais antiga** (`limit` de 1 a 200).
- `GET /api/alerts/out-of-range?hours=24`
  Por silo da empresa: `{ siloId, siloName, windowSeconds, outOfRangeSeconds, percentOutOfRange, episodes, activeNow }`.
  Regra de cálculo: "fora da faixa" = com algum alerta aberto. Cada alerta é um episódio (início = disparo; fim =
  resolução, ou agora se ainda estiver aberto), recortado na janela. Episódios simultâneos de regras diferentes
  contam **uma vez só** (união dos intervalos). A rota fica antes de `/:id` para não ser lida como id.

Arquivos: `modules/sensor-readings/sensor-reading.{service,controller,routes}.ts` e
`modules/alerts/alert.{service,controller,routes}.ts`.

O endpoint antigo `GET /api/sensor-readings/silo/:siloId` continua igual (todas as leituras, ordem crescente,
filtros `startDate` e `endDate`). Ele devolve tudo sem limite, então as telas passaram a usar `history` e `recent`.

## 3. Frontend

Novos arquivos: `hooks/usePolling.ts`, `hooks/useAlertWatcher.ts`, `components/SensorChart.tsx`,
`components/ToastStack.tsx`, `utils/format.ts`, `utils/chart.ts`, `pages/Regras.tsx`.
Reescritos: `pages/Dashboard.tsx`, `pages/Sensores.tsx`, `pages/Alertas.tsx`, `components/Layout.tsx`.
`pages/Silos.tsx` e `pages/Dispositivos.tsx` ganharam atualização automática. Rota nova: `/regras` (admin).

Comportamentos a documentar:

- **Atualização automática** (`usePolling`): consulta já ao abrir e depois a cada intervalo; não sobrepõe
  chamadas; **pausa com a aba escondida** e atualiza na hora ao voltar; um erro não interrompe o ciclo.
- **Estado do silo**: crítico se há alerta crítico ativo; atenção se há alerta de atenção; **sem dados** se não há
  placa online; senão seguro. Alerta apenas informativo não muda o estado. O estado geral é o pior entre os silos.
  Só se diz "seguro" com a placa online.
- **Avisos**: consulta `/alerts/active` a cada 5 s. A primeira consulta só guarda o que já existe (não avisa de
  tudo ao abrir). Depois, alerta com id novo gera aviso (máximo de 4 na tela, some em 12 s, clique leva a
  Alertas). Trocar de empresa zera o histórico de avisos.
- **Gráficos**: eixo de tempo com marcações redondas no horário local (calculadas em `utils/chart.ts`: 10 min
  para 1 h, 1 h para 6 h, 4 h para 24 h, 1 dia para 7 dias), janela fixa do período escolhido, linha interrompida
  onde não há dado, mensagem "Carregando…" até a primeira resposta e "Sem dados neste período" quando a série
  está vazia.
- **Sensor de fumaça** (topo da tela Regras de alerta): por silo, a caixa "Habilitar" liga ou desliga o MQ-2 (fumaça); com o sensor habilitado, dois limites (amarelo = alerta, vermelho = alarme) e caixas de buzzer para cada um. Salvar cria ou atualiza as regras `Fumaça · amarelo`/`Fumaça · vermelho` e a placa recebe tudo por MQTT.
- **Regras de alerta**: criar, editar, ativar/desativar e excluir (com a opção de buzzer por regra); a tela explica que o DHT11 mede a umidade do
  ar (não a do grão) e que a luminosidade é um valor bruto (0 a 4095). As regras ativas também vão para a
  placa por MQTT e viram o alarme local (ver `MQTT-implementacao.md`, seção 12).

## 4. Defeitos encontrados e corrigidos no caminho

- A tabela de leituras de Sensores mostrava as **15 mais antigas** (o endpoint devolve em ordem crescente e a
  tela pegava as primeiras). Agora usa `recent`, que já vem da mais nova para a mais antiga.
- O endpoint antigo carregava o histórico inteiro a cada chamada, inviável para gráfico e atualização automática.
- No primeiro desenho do gráfico, o eixo de tempo gerava 70+ marcações sobrepostas; foi trocado por marcações calculadas.
- Antes da primeira resposta, todos os gráficos diziam "sem dados"; agora dizem "Carregando…".

## 5. Verificação

- **Backend, endpoints novos** (Postgres real, MQTT desativado): 37 verificações. Inclui 24 h de leituras com
  contagem exata (1440 amostras = 1440 no banco), média ponderada das faixas igual à média real, ordem
  cronológica, `null` para sensor ausente, validação de parâmetros, isolamento entre empresas, e tempo fora da
  faixa com valores calculados à mão (episódios sobrepostos, parcialmente fora da janela e ainda abertos).
  Também prova que o backend sobe e grava leituras com o MQTT desativado.
- **Regressão do MQTT** (Mosquitto real): uma placa 30/30 e três placas 14/14, repetidos depois das mudanças.
- **Frontend**: 44 testes automatizados (`npm test`): funções de formatação e estado, ciclo de atualização
  (pausa com a aba escondida, não sobrepõe), avisos de alerta, marcações do eixo, e as telas Dashboard, Sensores,
  Alertas e Regras com API simulada (URLs chamadas e dados enviados). Foi feita uma checagem de mutação (quebrar
  de propósito duas regras): os testes detectaram as duas.
- `tsc` e `npm run build` limpos nos dois lados.
- **Visual**: o componente de gráfico foi renderizado com os dados reais do teste (curva de dia e noite) e inspecionado em imagem.

**Não verificado:**
- As telas inteiras (CSS, grade, faixa de estado, avisos, layout no celular) **não foram vistas em navegador**;
  só o gráfico foi inspecionado visualmente. Os testes cobrem comportamento, não aparência.
- O gráfico em navegador real (a inspeção usou jsdom, sem medir texto de verdade).
- A atualização automática sobre rede real e com vários usuários ao mesmo tempo.

## 6. Limitações conhecidas

- Os gráficos mostram **médias por faixa**. Em 24 h, cada ponto é a média de 10 min, então um pico curto fica
  suavizado. A lista de alertas é a fonte para eventos críticos; uma faixa mín/máx poderia ser acrescentada.
- "Faixa ideal" = as Regras de alerta cadastradas. Sem regras, o tempo fora da faixa é sempre zero.
- Um alerta aberto conta como fora da faixa **até agora**, mesmo se a placa ficar offline (o alerta só se
  resolve quando chega uma leitura normal).
- A consulta periódica gera tráfego constante (a cada 3 a 5 s por aba aberta). Para muitos usuários, o caminho é
  trocar por eventos enviados pelo servidor (SSE).
- O pacote de produção do frontend ficou com ~720 kB (218 kB comprimido), por causa da biblioteca de gráficos;
  dá para dividir em partes depois.

## 7. O que falta (próximos blocos)

1. ~~Limites do alarme da placa vindo do painel por MQTT~~ **Feito**: ver a seção 12 de `MQTT-implementacao.md`.
2. Simulador de placas (2º e 3º dispositivo, histórico para os gráficos), teste de estresse (95%), teste de
   precisão de ±2 °C com termômetro de referência, e placa real ligada por 24 h antes da apresentação.
3. Decisão de hospedagem para o critério "dashboard online e acessível".
4. Documentação final (instalação, API, README, relatório).

- **Dados do broker para o firmware** (tela Dispositivos): lista o IP da rede local do computador do backend (`GET /api/devices/broker-info`), avisa quando o `MQTT_URL` usa `localhost` e monta as linhas `MQTT_HOST`, `MQTT_PORTA`, `MQTT_PREFIXO` (e `DEVICE_KEY`/`DEVICE_TOKEN` no cadastro) com botão de copiar.

- **Taxa de atualização**: seletor "Atualizar a cada" no cabeçalho (padrão da tela, 2, 3, 5, 10, 30 ou 60 s), guardado no navegador; vale para todas as telas que consultam o servidor.
