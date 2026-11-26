#!/usr/bin/env bash
# Cria o arquivo de senhas do broker (mosquitto/config/passwd) usando o
# próprio Mosquitto em Docker. Uso: ./criar-usuarios.sh [senha-backend] [senha-placas]
set -euo pipefail
cd "$(dirname "$0")"

BACKEND_PASS="${1:-silosguard-backend-dev}"
DEVICE_PASS="${2:-silosguard-device-dev}"

docker run --rm -v "$(pwd)/config:/mosquitto/config" eclipse-mosquitto:2 sh -c \
  "mosquitto_passwd -b -c /mosquitto/config/passwd silosguard-backend '$BACKEND_PASS' && \
   mosquitto_passwd -b /mosquitto/config/passwd silosguard-device '$DEVICE_PASS'"

echo "Arquivo config/passwd criado."
echo "Usuários: silosguard-backend (backend/.env) e silosguard-device (firmware)."
echo "ATENÇÃO: se usou as senhas padrão, são só de desenvolvimento. Troque antes de expor fora do seu computador."
