# Atualização 2026-11-04 — painel mais dinâmico

- Intervalo de leitura do silo agora aceita a partir de **2 s** (antes 10 s), no backend, no painel e no firmware. Para bancada: 2 a 5 s; para o requisito do projeto: 900 s (15 min).
- Painel consulta a cada 3 s (Dashboard, Alertas, Sensores) e 5 s (Silos, Dispositivos) por padrão, e o usuário escolhe outra taxa (2, 3, 5, 10, 30 ou 60 s) no seletor "Atualizar a cada" do cabeçalho; a escolha fica guardada no navegador.
- Nada fixo: o intervalo de envio da placa é definido por silo na tela Silos; o mínimo aceito vem de `READING_INTERVAL_MIN_SECONDS` no `.env` do backend (padrão 2) e, no firmware, de `INTERVALO_ENVIO_MINIMO_S`.

# Atualização 2026-11-03 — IP do broker no painel

- Novo `GET /api/devices/broker-info` e bloco "Dados do broker para o firmware" na tela Dispositivos (e no cadastro do dispositivo): IP da rede local, porta, prefixo e linhas prontas para o firmware, com aviso contra `localhost` e `mqtt://`.
- Comentário no firmware sobre `MQTT_HOST` (só o IP).
- **Correção:** o painel pedia login de novo ao recarregar (F5 / Ctrl+F5). Agora a sessão é restaurada a partir do token guardado (se ainda válido) e `GET /api/users/me` completa nome e e-mail. Token vencido ou recusado volta ao login.
- **Correção:** tela branca em Silos (`level.toFixed is not a function`): o PostgreSQL devolve DECIMAL como texto. Temperatura, umidade, nível e capacidade agora saem como número na API, e a tela de Silos também converte.

# Atualização 2026-10-31 — MQ-7 removido

O MQ-7 (CO) foi retirado do projeto porque exige 24/48 h de pré-aquecimento, inviável na apresentação. Permanecem DHT11, LDR, potenciômetro, MQ-2, OLED, LED e buzzer.

- **Migration** `20261031000000-remove-co-mq7.js`: apaga regras/alertas de métrica `co`, remove `sensor_readings.co` e `silos.co_enabled` e recria os ENUMs sem `co` (rode `npm run db:migrate`).
- **API/MQTT**: sem `co` nas leituras, na config (`sensors` só tem `smoke`) e nas métricas de regra (`co` é recusado com 400).
- **Firmware**: sem MQ-7/GPIO1 (livre); regras antigas com `co` são ignoradas.
- **Painel**: 5 gráficos; cartão "Sensor de fumaça (MQ-2)" na tela Regras.

# Alterações e validação técnica — Silos Guard

Contexto: validação do backend/frontend existentes + adição do sensor de
nível e do sensor de gás, a pedido do Thales. Nenhum arquivo foi removido;
todas as mudanças são aditivas (não quebram o que já funcionava).

## Backend — recursos novos

1. **Nova migration** `20260916000000-add-level-and-gas-config.js`
   - `silos.height_cm` (DECIMAL, nullable): altura útil do silo, usada para
     converter a distância do sensor ultrassônico em nível (%).
   - `silos.reading_interval_seconds` (INTEGER, default 900): intervalo
     entre leituras do ESP32, configurável pelo dashboard.
   - `sensor_readings.gas` (DECIMAL, nullable): leitura do sensor de
     gás/fumaça (ex.: MQ-2).
   - `enum_alert_rules_metric` ganhou o valor `'gas'`.
   - **Rode `npm run db:migrate` no backend antes de subir o firmware.**

2. **Modelos/DTOs atualizados**: `Silo` (heightCm, readingIntervalSeconds),
   `SensorReading` (gas), `AlertRule` (`AlertMetric` agora inclui `"gas"`).

3. **`silo.controller.ts` / `silo.service.ts`**: criação e atualização de
   silo agora aceitam e validam `heightCm` e `readingIntervalSeconds`.

4. **`device-reading.controller.ts`**: passa a aceitar (e repassar para
   avaliação de alertas) o campo `gas`. Continua aceitando `null` para
   qualquer métrica sem sensor correspondente (ex.: `luminosity`).

5. **`alert.service.ts`**: descrição textual da métrica `gas` para uso em
   mensagens de alerta.

6. **Novo endpoint** `GET /api/device-config` (autenticado com o mesmo
   header `DeviceKey` usado em `/api/device-readings`): devolve
   `heightCm` e `readingIntervalSeconds` do silo do dispositivo, para o
   firmware buscar a calibração sem precisar ser reflashado.

## Backend — bugs de compilação corrigidos

Rodar `npx tsc --noEmit` (checagem de tipos "de verdade") revelou que o
projeto **não compilava**, apesar do `npm run dev` parecer funcionar — o
script de dev usa `ts-node-dev --transpile-only`, que pula a checagem de
tipos e mascarava os problemas. Achados e correções:

1. **`auth.controller.ts`**: não importava `Request` do Express. O
   TypeScript resolvia `Request` para o tipo global da Fetch API (do
   `lib.dom`), incompatível com `req.body`. Isso quebrava
   `registerController`, `loginController` e as rotas em
   `auth.routes.ts`. **Corrigido** com o import correto.

2. **Padrão sistêmico em 7 arquivos** (`alert-rule.controller.ts`,
   `alert.controller.ts`, `dashboard.controller.ts`,
   `device.controller.ts`, `sensor-reading.controller.ts`,
   `silo.controller.ts`, `user.controller.ts`): todos assumiam
   `req.user.companyId` sempre definido, mas o tipo é `number |
   undefined` (só existe depois de `POST /api/auth/select-company` ou
   `POST /api/companies`). Eram 28 erros de compilação. **Corrigido**:
   cada handler agora responde `400 "Selecione uma empresa antes de
   continuar."` quando `companyId` está ausente, e só então usa o
   valor (já corretamente estreitado pelo TypeScript).

3. Resultado: **`npx tsc --noEmit` e `npm run build` agora terminam sem
   nenhum erro.**

## Frontend — bugs de compilação corrigidos

`npx tsc --noEmit` no frontend também apontava ~240 erros, quase todos
por dependências ausentes do `package.json`:

1. `@types/react`, `@types/react-dom`, `@types/node` não estavam
   declarados como dependência — **adicionados**.
2. `lucide-react` é importado em `components/Layout.tsx` mas nunca foi
   listado como dependência — **adicionado**.
3. Faltava `src/vite-env.d.ts` (`/// <reference types="vite/client" />`),
   necessário para o import de `global.css` e tipagem de `import.meta.env`
   — **criado**.
4. `types/index.ts`: `SensorReading` ganhou `level` e `gas` (já existiam
   no backend, mas não apareciam no tipo do frontend).
5. Bugs pontuais restantes (4 erros) depois de resolver o acima:
   - `contexts/AuthContext.tsx` não expunha `logout` (só `signOut`), mas
     `components/Layout.tsx` chamava `logout()` — **adicionado `logout`
     como alias de `signOut`** no contexto.
   - `components/StatCard.tsx` não aceitava a prop `detail`, usada em
     `pages/Sensores.tsx` — **adicionada como prop opcional**.
6. Resultado: `npx tsc --noEmit` e `npm run build` (`tsc -b && vite
   build`) agora terminam sem nenhum erro.

### Consolidação do frontend (duas interfaces → uma)

O frontend tinha **dois conjuntos completos** de layout + páginas, e só
um estava de fato no ar. Optamos pelo conjunto com o visual mais
elaborado (cards, ícones, telas dedicadas por domínio) e o ligamos
inteiramente à API real:

- **Removidos**: `layouts/AppLayout.tsx`, `pages/CrudPage.tsx` (a rota
  genérica de tabela CRUD) e `src/styles.css` (CSS duplicado).
- **Mantido e ligado ao backend**: `src/App.tsx` agora só monta
  `AuthProvider` + `BrowserRouter` + `routes/index.tsx`, que roteia para
  `components/Layout.tsx` + `pages/Dashboard.tsx` /
  `pages/Sensores.tsx` / `pages/Silos.tsx` / `pages/Alertas.tsx` /
  `pages/Relatorios.tsx`.
- **`contexts/AuthContext.tsx`** reescrito para cobrir o fluxo real de
  multi-tenant: login → se o token já vier com `companyId`, entra
  direto; se o usuário tiver várias empresas, `pages/Login.tsx` mostra
  uma tela para escolher; se não tiver nenhuma, mostra uma tela para
  criar a primeira (`POST /api/companies`).
- **`pages/Dashboard.tsx`**: agora busca `GET /dashboard/summary` (o
  path real; antes chamava `/dashboard`, que não existe) e mostra os
  totais reais (silos, dispositivos online/offline, alertas ativos) e
  as últimas leituras.
- **`pages/Sensores.tsx`**: seletor de silo real (`GET /silos`) +
  última leitura (`GET /sensor-readings/silo/:id/latest`) + histórico
  (`GET /sensor-readings/silo/:id`). Os valores mostrados agora
  refletem os sensores reais do firmware (DHT22, ultrassônico, MQ-2),
  não mais os rótulos fixos "DHT11"/"LDR" que estavam hard-coded.
- **`pages/Silos.tsx`**: lista `GET /silos`, cruza com a última leitura
  de cada silo (nível) e com `GET /alerts/active` (para colorir o
  status normal/atenção/crítico) — antes era um array fixo no código.
- **`pages/Alertas.tsx`**: lista `GET /alerts/active` de verdade, com
  botões que chamam `PATCH /alerts/:id/acknowledge` e
  `PATCH /alerts/:id/resolve`.
- **`pages/Relatorios.tsx`**: seletor de silo + histórico de leituras
  (`GET /sensor-readings/silo/:id`) com exportação em CSV no navegador
  (não existe endpoint de relatório dedicado no backend; esta é uma
  solução simples do lado do cliente).
- **`types/index.ts`**: reescrito para bater exatamente com os campos
  do backend (`Device.deviceKey` em vez de `identifier`,
  `AlertRule.condition` em vez de `operator`, `Alert` com todos os
  campos reais, `DashboardSummary`, etc.) — a divergência apontada
  antes está resolvida.
- **`services/api.ts`**: URL padrão corrigida (`3000`, não mais
  `3333`), e o interceptor de auth não sobrescreve mais um header
  `Authorization` passado manualmente (necessário para as chamadas de
  `select-company`/criação de empresa, que usam um token ainda não
  salvo em `localStorage`).
- **`theme/global.css`**: consolidado num único arquivo cobrindo todas
  as classes realmente usadas pelas páginas mantidas.

## Telas de cadastro (CRUD) de silos e dispositivos (adicionado depois)

As telas de `Silos` e `Sensores` só listavam dados — não existia forma de
cadastrar um silo ou uma placa (dispositivo) pelo frontend, só pela API.
Adicionado:

- **`pages/Silos.tsx`**: botão "+ Novo silo" abre um formulário
  (nome, descrição, capacidade, unidade, `heightCm`,
  `readingIntervalSeconds`); cada card ganhou "Editar" e "Excluir",
  chamando `POST` / `PUT` / `DELETE /api/silos`.
- **`pages/Dispositivos.tsx`** (tela nova, com item de menu "Dispositivos"
  em `components/Layout.tsx`): lista os dispositivos (`GET /api/devices`),
  cadastra um novo com seletor de silo (`POST /api/devices`), e mostra
  **em destaque** o `deviceKey` e o `token` retornados — já que o backend
  só devolve o token uma vez, a tela deixa isso bem explícito antes de
  fechar o aviso. Também dá pra ativar/desativar (`PUT`) e excluir
  (`DELETE`) um dispositivo.

## Permissões de operador corrigidas + troca de senha (adicionado depois)

Erro real de permissão apontado pelo Thales: `siloRoutes` e
`deviceRoutes` bloqueavam **toda** a rota (inclusive `GET`) para quem
não era `admin` — um operador não conseguia nem visualizar silos ou
dispositivos, só o admin. Corrigido:

- **`silo.routes.ts`** / **`device.routes.ts`**: leitura (`GET /`,
  `GET /:id`) agora é liberada para qualquer usuário autenticado da
  empresa; só cadastro/edição/remoção continuam exigindo `admin`.
- **`pages/Silos.tsx`** / **`pages/Dispositivos.tsx`**: os botões de
  criar/editar/excluir (e a coluna "Ações" da tabela de dispositivos)
  só aparecem para `profile === 'admin'` — reforço de UX, já que o
  backend também bloqueia.
- **Nova rota** `PUT /api/users/me/password`, liberada pra **qualquer
  perfil** (diferente do resto de `/api/users`, que é admin-only): é
  como um operador troca a própria senha, já que ele não tem acesso à
  tela de Usuários. Trocar a senha incrementa `tokenVersion` e invalida
  a sessão atual (o usuário precisa logar de novo).
- **Nova página `pages/MinhaConta.tsx`**, com link "Minha conta" visível
  para todos os perfis (diferente de "Usuários"/"Empresas", que
  continuam só-admin) — mostra nome/e-mail/perfil e o formulário de
  troca de senha.

## Bug de CSS real: botão "Salvar" branco nos formulários (corrigido)

A primeira tentativa de correção mexeu no botão errado (o "+ Novo
silo"/"+ Novo usuário", que já estava certo). O botão realmente branco
era o **"Salvar" dentro dos formulários** (ao lado de "Cancelar"): a
regra `.form-actions button` (fundo branco, sem cor definida) tem mais
especificidade CSS que `.primary` sozinha, então vencia mesmo com a
classe `primary` aplicada. Corrigido tornando
`.form-actions button.primary` explícito sobre fundo e cor
(`background:#176b4b;color:#fff`), com especificidade suficiente para
vencer a regra genérica.

## Responsividade da área administrativa (corrigido)

Resposta direta: não, ainda não estava totalmente responsiva —
conferi e havia lacunas reais deixadas pelas telas adicionadas nas
últimas rodadas (modais, tabelas de Dispositivos/Usuários/Empresas,
card de detalhes do silo):

- **Tabelas sem rolagem horizontal**: `Dashboard`, `Dispositivos`,
  `Empresas`, `Sensores` e `Usuários` tinham `<table>` direto no
  layout, sem contêiner de scroll — em telas estreitas isso quebrava o
  layout (rolagem horizontal da página inteira) ou cortava colunas.
  Todas agora ficam dentro de uma `<div className="table-scroll">`
  (`overflow-x:auto`).
- **`.form-grid` e `.silo-details` ficavam sempre em 2 colunas**,
  mesmo em telas pequenas — os modais de criar/editar (Silos,
  Dispositivos, Usuários, Empresas, Minha Conta) ficavam com campos
  espremidos no celular. Adicionado breakpoint que colapsa para 1
  coluna.
- **Modal em tela cheia no mobile**: `.modal-box` agora ocupa a
  largura toda e abre "colado" na base da tela (como uma folha
  deslizante) em vez de ficar centralizado e pequeno.
- **`deviceKey`/`token`** (card de credenciais do dispositivo) agora
  quebram linha (`word-break`) em vez de estourar a largura da tela.
- **`.page-heading`** (título + botão "+ Novo X") e **`.alert`**
  (linha de alerta com badge e botões) ganharam `flex-wrap`, para não
  espremer texto e botões numa linha só em telas estreitas.

## Empresa explícita ao cadastrar silo/usuário (adicionado depois)

O Thales apontou que não dava pra "ligar" um silo ou um operador a uma
empresa pelo frontend — na prática, a ligação já existia (todo
`POST /api/silos` e `POST /api/users` sempre usava a empresa "ativa" da
sessão), mas isso era **implícito**: não tinha nenhum lugar mostrando ou
deixando escolher qual empresa. Corrigido:

- **`POST /api/silos`** e **`POST /api/users`** agora aceitam um
  `companyId` opcional no corpo da requisição. Se informado, o backend
  confere que o usuário autenticado é **admin daquela empresa
  especificamente** (`isCompanyAdmin`, novo helper em
  `user-companies/user-company.service.ts`) antes de usar; caso
  contrário, mantém o comportamento anterior (usa a empresa ativa da
  sessão). Retorna `403` se o admin não pertencer à empresa informada.
- **JWT ganhou o campo `companyName`**, emitido em `login`,
  `select-company` e na criação de empresa — antes só existia
  `companyId`, então o frontend não tinha como mostrar o nome da
  empresa atual sem uma chamada extra (que operadores nem podem fazer,
  já que `/api/companies` é admin-only).
- **`components/Layout.tsx`**: nome da empresa atual agora aparece
  fixo na barra lateral, abaixo do logo — visível para qualquer
  perfil, já que vem do token, não de uma chamada à API.
- **`pages/Silos.tsx`** e **`pages/Usuarios.tsx`**: o formulário de
  criação ganhou um campo **"Empresa"**, mas só aparece quando o admin
  de fato pertence a mais de uma empresa (evita poluir o formulário
  para o caso comum de uma empresa só). Edição não permite trocar a
  empresa do recurso — só a criação.

## Card do silo confuso: traço isolado e barra sem contexto (corrigido)

Antes da primeira leitura do sensor chegar, o card mostrava um "—"
sozinho (em fonte grande, parecia um traço quebrado) e uma barra cinza
vazia, sem nenhuma explicação — dava a entender que faltava
informação. Trocado por uma mensagem explícita: "Sem leitura ainda —
aguardando o primeiro envio do dispositivo", e a barra de nível só
aparece quando há um valor de fato.

## Rodada de correções: modais, online real, multi-empresa e card do silo

**1. Formulários viraram modal (pop-over), em vez de empurrar a lista
para baixo.** Novo componente `components/Modal.tsx`, aplicado em
`pages/Silos.tsx` (criar/editar), `pages/Dispositivos.tsx` (criar),
`pages/Usuarios.tsx` (criar/editar), `pages/Empresas.tsx` (criar/editar)
e `pages/MinhaConta.tsx` (troca de senha, que antes ficava sempre
visível na página).

**2. "Online" dos dispositivos agora é real, não um toggle manual.**
Antes, o dashboard e a tela de Dispositivos consideravam "online"
qualquer dispositivo com `status: "active"` — um campo que só o admin
liga/desliga manualmente, sem relação com o ESP32 estar de fato
mandando dado. Corrigido:
- Novo helper `isDeviceOnline(lastSeenAt, readingIntervalSeconds)` em
  `device.service.ts`: considera online se houve contato (leitura OU
  consulta de config) nos últimos `3x o intervalo de leitura do silo`
  (piso de 2 minutos, para silos com intervalo bem curto).
  `deviceAuthMiddleware` já atualizava `lastSeenAt` a cada chamada
  autenticada do dispositivo — só faltava usar esse dado.
- `GET /api/devices`, `GET /api/devices/:id` e `GET /api/dashboard/summary`
  agora devolvem um campo `online: boolean` calculado, mantendo `status`
  (o toggle manual) como um campo separado.
- `pages/Dispositivos.tsx` ganhou uma coluna **"Conexão"** (Online/Offline,
  calculada) separada da coluna **"Status"** (Ativo/Inativo, o toggle do
  admin).

**3. Isolamento por empresa — já estava correto, conferido.** O
Thales pediu para garantir que um operador só veja os silos da própria
empresa, e que todo silo cadastrado fique amarrado à empresa de quem
cadastrou. Auditoria confirmou que isso já valia desde a primeira
versão do backend: `findAllSilos`, `findAllDevices`,
`findAllSensorReadings`/`findLatestSensorReading`/`findReadingsBySilo`
e `createSilo`/`createDevice` sempre filtram ou associam por
`companyId` (do usuário autenticado, via `req.user.companyId`). Nenhuma
mudança de código foi necessária aqui.

**4. Card do silo tinha menos informação do que o formulário
preenchia.** O card só mostrava nome, nível e status — capacidade,
unidade, altura útil, intervalo de leitura e status ativo/inativo do
silo ficavam invisíveis depois de cadastrados (dava a impressão de
"informação sumida", como o Thales suspeitou, embora não fosse um bug
de CSS desta vez). Adicionado um bloco `.silo-details` no card com
todos esses campos, mais a descrição do silo quando preenchida.

## Tela de cadastro de conta (adicionado depois)

A tela de login só tinha "entrar" — não existia forma de criar uma conta
pelo próprio frontend, só via API (`POST /api/auth/register`). Adicionado
um alternador "Ainda não tenho conta" em `pages/Login.tsx`, com um
`register()` novo em `AuthContext.tsx` que reaproveita o mesmo fluxo de
pendência de empresa já existente (como o registro sempre volta sem
empresa vinculada, cai direto na tela de "criar empresa").

## Telas de Usuários e Empresas (multi-empresa e operadores)

Pedido do Thales: o admin que cria a empresa precisa poder cadastrar
"operários" (operadores) do sistema, e também poder ter mais de uma
empresa. O backend já suportava os dois casos (`POST /api/users` já
associa o novo usuário à empresa **atual** do admin com `profile`
`admin`/`operator`; `POST /api/companies` já permite criar mais
empresas e devolve um token trocado para a nova empresa) — só faltava
a interface. Adicionado:

- **`AuthContext.tsx`**: agora decodifica `companyId` **e** `profile`
  do token (não só `companyId`) e guarda os dois em `user`. Duas
  funções novas, distintas do fluxo de onboarding (`selectCompany`/
  `createCompany`, que usam um token ainda não persistido): `switchCompany(companyId)`
  e `addCompany(name)`, que operam com a sessão já ativa (o token vem
  do `localStorage` via o interceptor do `api.ts`).
- **`pages/Usuarios.tsx`** (tela nova): lista os usuários da empresa
  atual (`GET /api/users`, que já vem com o perfil de cada um via
  `userCompanies`), formulário de criação com seletor Operador/Administrador
  (`POST /api/users`), edição (`PUT`, com troca de senha opcional) e
  remoção (`DELETE`).
- **`pages/Empresas.tsx`** (tela nova): lista as empresas do usuário
  (`GET /api/companies`), destaca a empresa atual, permite entrar em
  outra (`switchCompany` → `POST /api/auth/select-company`) e criar mais
  uma (`addCompany` → `POST /api/companies`, entrando automaticamente
  nela).
- **`components/Layout.tsx`** / **`routes/index.tsx`**: os itens de menu
  "Usuários" e "Empresas" só aparecem para `profile === 'admin'`, e as
  rotas correspondentes redirecionam para `/` se um operador tentar
  acessá-las direto pela URL — o backend já bloqueia essas rotas por
  `roleMiddleware("admin")`, isso é só reforço de UX.

## Itens removidos a pedido do Thales

- `database/database.sql` (schema MySQL desatualizado; a fonte da
  verdade já eram as migrations Sequelize).
- `node-red/` (pasta vazia, remanescente do plano inicial com
  MQTT/Node-RED).
- `backend/src/middlewares/tenant.middleware.ts` (arquivo vazio, código
  morto — a checagem de `companyId` já foi resolvida diretamente nos
  controllers, ver correção de bug acima).

## Pontos que ficaram em aberto

- O termo de abertura do projeto especifica **MQTT**; o backend
  implementado usa **HTTP REST** com token por dispositivo. Ver
  `firmware/README.md` para a recomendação e a comparação de esforço.
- Sensor de luminosidade: será adicionado por conta do Thales — ver a
  atualização de pinagem em `firmware/README.md` e `config.h`.


---

## 2026-10-08 — Simplificação do hardware

Mudanças pedidas pelo grupo, aplicadas em firmware, backend, painel e documentação:

- **Sem botões:** os 4 botões (GPIO16, 17, 18, 21) saíram. O display alterna as 2 telas sozinho (5 s),
  o buzzer só para quando a condição some, o envio imediato fica só para alarme novo e a reconexão de
  Wi-Fi e broker é sempre automática.
- **LDR simples de 2 pinos** no lugar do módulo: uma perna no 3V3, a outra no GPIO10 e, dali, um resistor
  de 10 kΩ ao GND (divisor de tensão). Mais luz = valor maior.
- **Potenciômetro (nível do silo)** do GPIO2 para o **GPIO1** (ADC1). Os pinos dos antigos botões (16, 17, 18)
  são ADC2, que não funciona com o Wi-Fi ligado, e o 21 não tem ADC; por isso não servem para o cursor.
- **HC-SR04 removido** (TRIG GPIO42, ECHO GPIO41, jumper GPIO40, `NIVEL_MODO`, altura útil do silo).
  O nível vem sempre do potenciômetro.
- **MQ-2 removido** (GPIO1 passa ao potenciômetro; `USAR_MQ2`, limites e métrica de gás).
- **Backend:** migration `20261008000000-remove-gas-and-silo-height.js` remove `sensor_readings.gas`,
  `silos.height_cm` e a métrica `gas` do enum; regras de gás existentes são apagadas. O `device-config` não
  envia mais `heightCm`; a leitura não aceita nem grava `gas`; criar ou editar regra com métrica fora de
  temperatura, umidade, luminosidade e nível devolve 400.
- **Painel:** sem gráfico, coluna e regra de gás; sem campo de altura útil no formulário e no cartão do silo.

## 2026-10-08 (ajuste de pinos para protoboard pequena)

- **Potenciômetro (cursor)** do GPIO1 para o **GPIO5** (ADC1, lado esquerdo da placa, mesmo lado dos demais componentes).
- **Buzzer (+)** do GPIO5 para o **GPIO16** (saída digital; funciona em qualquer GPIO, inclusive ADC2). Só essas duas ligações mudaram.

## 2026-10-14 (MQ-7 e MQ-2)

- **MQ-7 (monóxido de carbono, campo `co`)** no GPIO1 e **MQ-2 (fumaça, campo `smoke`)** no GPIO2, ambos ADC1, com VCC em 5 V
  e divisor de tensão 10 kΩ + 15 kΩ na saída AO (o AO chega a 5 V; o pino aguenta 3,3 V). Opções `USAR_MQ7` e `USAR_MQ2`.
- Leitura bruta 0 a 4095, sem calibração em ppm. Aquecimento de 2 min: antes disso os campos vão `null` e as regras de gás
  não são avaliadas. Limites padrão: alerta ≥ 1800 e alarme ≥ 2500 (a ajustar nas Regras de alerta).
- Display OLED com **3 telas** (valores, gases, rede), alternando a cada 5 s.
- Backend: migration `20261014000000-add-co-and-smoke` (colunas `co` e `smoke` em `sensor_readings` e os valores `co` e `smoke`
  nos ENUMs `enum_alert_rules_metric` e `enum_alerts_metric`; o enum dos alertas nunca teve valores de gás antes, o que é corrigido).
  Rode `npm run db:migrate`.
- Painel: 6 gráficos, regras de CO e fumaça, colunas novas no CSV de relatórios.
- Verificação: 21 testes funcionais do firmware no computador, 44 do painel, migração (aplicar, desfazer, reaplicar) em PostgreSQL 16 e teste REST de ponta a ponta.

## 2026-10-14 (2) — Habilitar sensores de gás e buzzer por regra

- Painel (tela Regras de alerta): cartão "Sensores de gás" para habilitar/desabilitar o MQ-7 e o MQ-2 por silo, definir os limites de amarelo e vermelho e escolher se o buzzer apita em cada um. A regra comum também ganhou a caixa "Buzzer apita quando esta regra disparar" e a tabela, a coluna Buzzer.
- Backend: migration `20261014120000-add-gas-sensor-switches-and-rule-buzzer` (`silos.co_enabled`, `silos.smoke_enabled`, `alert_rules.buzzer`; regras críticas existentes ficam com buzzer ligado e silos com regras de gás ficam com o sensor habilitado). A configuração enviada à placa traz `sensors` e `buzzer` por regra. Rode `npm run db:migrate`.
- Firmware: lê os sensores de gás só se habilitados no painel (guardado na memória), e o buzzer só apita se alguma regra disparada tiver `buzzer`. Sem o campo (backend antigo), só as críticas apitam. Opções USAR_MQ7/USAR_MQ2 continuam como "o sensor está ligado fisicamente".
- Verificação: 28 testes funcionais do firmware no computador, 47 do painel, migração (aplicar, desfazer, reaplicar) em PostgreSQL 16 e teste REST.

## 2026-10-14 (3) — Sensor é DHT11 (temperatura com a vírgula deslocada)

- Firmware: `DHTTYPE` passa a ser `DHT11` (o sensor real). Com `DHT22` num sensor DHT11, 25 °C aparecia como 640. Leitura fora de -40 a 80 °C ou de 0 a 100% agora conta como falha (`-- (DHT)` no OLED) e avisa no Serial com `[DHT]`.
- O DHT11 mede 0 a 50 °C (±2 °C) e 20 a 90% de umidade (±5%), em passos de 1 unidade; painel, página de ligações, artigo e apresentação foram atualizados de DHT22 para DHT11.
- Verificação: 30 testes funcionais do firmware no computador, 47 do painel.
