# Referência da API — Silos Guard

Base URL local: `http://localhost:3000`. Todas as rotas de negócio ficam
sob o prefixo `/api`; `/health` é a exceção (fica na raiz).

Existem **dois esquemas de autenticação**:

| Esquema | Header | Usado por | Quem recebe o token |
| --- | --- | --- | --- |
| JWT (usuário) | `Authorization: Bearer <token>` | Painel web / administração | Pessoas (login) |
| DeviceKey (dispositivo) | `Authorization: DeviceKey <deviceKey>:<token>` | Firmware do ESP32 | Cada dispositivo cadastrado |

A coleção do Insomnia (`docs/silos-guard-insomnia-collection.json`) já
tem todas as chamadas abaixo prontas para uso.

---

## Health

### `GET /health`
Sem autenticação. Retorna `{ status: "ok", service: "silos-guard-backend" }`.

---

## Autenticação (`/api/auth`)

### `POST /api/auth/register`
Cria um usuário. **Sem autenticação.**
```json
{ "name": "Thales", "email": "thales@example.com", "password": "senha123" }
```
Retorna `{ user, companies: [], token }`. O token ainda não tem
`companyId` (perfil padrão `admin`) — use-o para criar a primeira
empresa (`POST /api/companies`).

### `POST /api/auth/login`
**Sem autenticação.**
```json
{ "email": "thales@example.com", "password": "senha123" }
```
Retorna `{ user, companies: [...], token }`. Se o usuário tiver
**exatamente uma** empresa, o token já vem com `companyId` embutido; se
tiver mais de uma, é preciso chamar `select-company` em seguida.

### `POST /api/auth/select-company`
Requer `Bearer`. Body: `{ "companyId": 1 }`. Retorna um novo token com
`companyId` e `profile` da empresa escolhida.

---

## Empresas (`/api/companies`) — perfil `admin`

CRUD padrão: `POST /`, `GET /`, `GET /:id`, `PUT /:id`, `DELETE /:id`.

`POST /api/companies` é especial: além de criar a empresa, associa o
usuário autenticado a ela como `admin` e **retorna um novo token já com
`companyId`** — é assim que um usuário recém-registrado "ganha" acesso
ao restante da API.

Body de criação:
```json
{ "name": "Fazenda Modelo", "document": "12345678000190", "email": "contato@fazenda.com", "phone": "17999999999" }
```

---

## Usuários (`/api/users`) — perfil `admin` (exceto bootstrap)

### `POST /api/users/bootstrap`
**Sem autenticação.** Cria um usuário `admin` sem empresa vinculada —
atalho para semear o primeiro acesso.
```json
{ "name": "Admin Inicial", "email": "admin@example.com", "password": "senha123" }
```

### CRUD (requer `Bearer` + perfil `admin`)
`POST /`, `GET /`, `GET /:id`, `PUT /:id`, `DELETE /:id`.
```json
{ "name": "Operador do Silo", "email": "operador@example.com", "password": "senha123", "profile": "operator" }
```
`profile` aceita `"admin"` ou `"operator"`. `companyId` também é
opcional aqui, com a mesma regra do cadastro de silo: se informado, o
admin precisa ser admin daquela empresa especificamente.

### `PUT /api/users/me/password`
Requer `Bearer`, **qualquer perfil** (admin ou operador) — é assim que
um operador troca a própria senha, já que ele não tem acesso ao resto
das rotas de usuários.
```json
{ "currentPassword": "senha-atual", "newPassword": "senha-nova-com-6+" }
```
Ao trocar a senha, o token atual é invalidado (a sessão é encerrada) —
é necessário logar de novo com a nova senha.

---

## Silos (`/api/silos`)

Leitura (`GET /`, `GET /:id`) liberada para qualquer usuário autenticado
da empresa (`admin` ou `operator`). Cadastro/edição/remoção (`POST`,
`PUT`, `DELETE`) exigem perfil `admin`.

Campos relevantes para o firmware:

| Campo | Tipo | Descrição |
| --- | --- | --- |
| `capacity` | number | Capacidade do silo |
| `unit` | `"kg"` \| `"ton"` | Unidade da capacidade |
| `readingIntervalSeconds` | integer (≥2) | Intervalo entre leituras do ESP32; padrão 900s (15 min) |
| `smokeEnabled` | boolean | Habilita a leitura do MQ-2 (fumaça) neste silo; padrão `false` |

```json
{
  "name": "Silo 1",
  "description": "Silo de milho - galpão A",
  "capacity": 120,
  "unit": "ton",
  "readingIntervalSeconds": 300
}
```

`companyId` é opcional: se omitido, o silo vai para a empresa ativa da
sessão atual (a que está no token). Se informado, o admin precisa ser
admin **daquela empresa especificamente** (não só de alguma empresa) —
caso contrário a API responde `403`. Use isso quando o admin tem mais
de uma empresa e quer cadastrar um silo para uma que não é a atual, sem
precisar trocar de empresa antes (`/api/auth/select-company`).

---

## Dispositivos (`/api/devices`)

Leitura (`GET /`, `GET /:id`) liberada para qualquer usuário autenticado
da empresa. Cadastro/edição/remoção exigem perfil `admin`.

### `POST /api/devices` (admin)
```json
{ "name": "ESP32 - Silo 1", "siloId": 1 }
```
Retorna:
```json
{
  "device": { "id": 1, "name": "ESP32 - Silo 1", "deviceKey": "...", "siloId": 1, "status": "active" },
  "token": "...",
  "warning": "Guarde este token. Ele não será exibido novamente."
}
```
`deviceKey` + `token` vão direto no `config.h` do firmware.

### Demais rotas
`GET /` e `GET /:id`: qualquer usuário autenticado. `PUT /:id`
(`{ "status": "inactive" }` para desativar) e `DELETE /:id`: perfil
`admin`.

Toda resposta de dispositivo (`GET /`, `GET /:id`, e a lista em
`dashboard.summary`) inclui um campo calculado `online: boolean`,
baseado em `lastSeenAt` comparado ao intervalo de leitura do silo (não
no campo `status`, que é só o liga/desliga manual feito pelo admin).

---

## Integração com o ESP32 — autenticação **DeviceKey**

Header em todas as chamadas desta seção:
```
Authorization: DeviceKey <deviceKey>:<token>
```

### `GET /api/users/me`
Qualquer usuário autenticado. Devolve `{ id, name, email }` do usuário do token.
O painel usa ao recarregar a página (F5) para restaurar a sessão guardada.

### `GET /api/devices/broker-info`
Qualquer usuário autenticado. Devolve os dados que o firmware precisa para
chegar ao broker, para a tela Dispositivos mostrar as linhas prontas:
```json
{ "enabled": true, "port": 1883, "topicPrefix": "silosguard",
  "addresses": [{ "adapter": "Wi-Fi", "address": "192.168.1.20" }],
  "configuredHost": null, "brokerIsLocal": true }
```
`addresses` são os IPv4 da rede local do computador do backend (sem loopback
nem 169.254.x.x). `configuredHost` traz o servidor do `MQTT_URL` quando ele
não é local; `brokerIsLocal` é `true` quando o `MQTT_URL` usa `localhost`
(vale para o backend, não para a placa).

### `POST /api/device-readings`
Chamada pelo firmware a cada ciclo de leitura.
```json
{ "temperature": 27.4, "humidity": 13.8, "luminosity": null, "level": 62.3, "smoke": 410 }
```
Qualquer campo sem sensor correspondente pode ir `null`. `smoke` (MQ-2) é leitura bruta do conversor (0 a 4095), sem calibração em ppm; a placa manda `null` enquanto o sensor aquece. `humidity` e
`level` são validados no intervalo 0–100. A leitura é salva e avaliada
contra as `AlertRule` ativas do silo.

### `GET /api/device-config`
Endpoint novo (adicionado para a integração com o firmware). Retorna a
calibração atual do silo do dispositivo:
```json
{ "siloId": 1, "siloName": "Silo 1", "readingIntervalSeconds": 300,
  "sensors": { "smoke": false }, "rules": [] }
```
O firmware chama isso no boot e a cada N leituras, para refletir
mudanças feitas no dashboard sem precisar reflashar.

---

## Leituras de sensores (`/api/sensor-readings`) — painel administrativo

- `POST /` (perfil `admin`): cadastro manual, mesmo formato de
  `device-readings` + `siloId` e `measuredAt` opcional.
- `GET /silo/:siloId`: histórico de leituras do silo.
- `GET /silo/:siloId/latest`: última leitura do silo.

---

## Regras de alerta (`/api/alert-rules`) — perfil `admin`

CRUD padrão.
```json
{
  "name": "Umidade crítica",
  "siloId": 1,
  "metric": "humidity",
  "condition": "greater_than",
  "threshold": 14,
  "severity": "critical"
}
```
- `metric`: `temperature` | `humidity` | `luminosity` | `level` | `smoke`
- `condition`: `greater_than` | `less_than` | `greater_than_or_equal` | `less_than_or_equal`
- `severity`: `info` | `warning` | `critical` (padrão `warning`). No painel e na placa: `warning` = LED amarelo, `critical` = LED vermelho.
- `buzzer`: boolean. Se o buzzer apita enquanto a regra estiver disparada. Padrão: `true` só para `critical`.

---

## Alertas (`/api/alerts`)

Gerados automaticamente quando uma leitura recebida viola uma regra ativa.

- `GET /`: todos os alertas da empresa.
- `GET /active`: apenas os não resolvidos.
- `GET /:id`: detalhe.
- `PATCH /:id/acknowledge` (perfil `admin` ou `operator`): marca como
  visto.
- `PATCH /:id/resolve` (perfil `admin` ou `operator`): marca como
  resolvido.

---

## Dashboard (`/api/dashboard`)

### `GET /api/dashboard/summary`
Resumo agregado (contagens/últimas leituras) usado na tela inicial do
painel web.

---

## Códigos de erro comuns

| Código | Situação |
| --- | --- |
| 400 | Corpo da requisição inválido, ou usuário autenticado mas sem `companyId` selecionado |
| 401 | Token ausente/inválido/expirado (JWT ou DeviceKey) |
| 403 | Usuário autenticado, mas perfil sem permissão para a ação |
| 404 | Recurso não encontrado (ou não pertence à empresa do usuário) |
