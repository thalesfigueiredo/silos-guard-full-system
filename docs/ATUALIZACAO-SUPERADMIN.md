# Atualização: superadmin, senha provisória e cadastro controlado

## Antes de tudo: backup
    docker exec <container_do_postgres> pg_dump -U <usuario> <banco> > backup-antes.sql

## Aplicar
1. Pare o backend. Substitua as pastas `backend/src`, `backend/.env.example` e `frontend/src` pelas novas (não apague o seu `backend/.env`).
2. No `backend/.env`, acrescente:
       SUPERADMIN_EMAIL=seu@email.com
       SUPERADMIN_PASSWORD=uma-senha-provisoria
       REGISTRATION_OPEN=true
3. `cd backend && npm run db:migrate` (só adiciona duas colunas em `users`; nenhum dado é alterado).
4. Reinicie o backend. O log deve mostrar `[ADMIN] ... superadmin`.
5. Frontend: `cd frontend && npm run build` (ou reinicie o `npm run dev`).

## Como funciona
- Se o e-mail de `SUPERADMIN_EMAIL` já existe no banco, ele é promovido e a senha atual continua valendo.
- Se não existe e há `SUPERADMIN_PASSWORD`, a conta é criada e o sistema exige trocar a senha no primeiro login.
- Esqueceu a senha: o administrador da empresa ou o superadmin gera uma senha provisória (menu Superadmin > Usuários). Ela aparece uma vez e deve ser trocada no primeiro acesso.
- `REGISTRATION_OPEN=false` fecha o cadastro aberto na tela de login.
- `/users/bootstrap` só funciona com o banco sem usuários.
- Em caso de problema: `npm run db:migrate:undo` remove as colunas novas.
