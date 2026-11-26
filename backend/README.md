# Silos Guard — Backend

## Configuração

1. Copie `.env.example` para `.env`.
2. Preencha as credenciais do PostgreSQL e `JWT_SECRET`.
3. Instale as dependências:

```bash
npm install
```

4. Execute as migrations:

```bash
npm run db:migrate
```

5. Inicie em desenvolvimento:

```bash
npm run dev
```

## Autenticação

- `POST /api/auth/login`: retorna o usuário, empresas disponíveis e um token. Se houver uma única empresa, o token já contém o contexto dela.
- `POST /api/auth/select-company`: exige `Authorization: Bearer <token>` e recebe `{ "companyId": 1 }`.
- Rotas protegidas devem receber `Authorization: Bearer <token>`.

## Verificação

```bash
npm run build
```

As migrations existentes devem ser executadas apenas quando o banco ainda não estiver atualizado. A alteração do fluxo de autenticação não exige novas migrations.
