# Cria o arquivo de senhas do broker (mosquitto/config/passwd) usando o
# próprio Mosquitto em Docker.
# Uso: .\criar-usuarios.ps1 [-BackendPassword senha] [-DevicePassword senha]
param(
  [string]$BackendPassword = "silosguard-backend-dev",
  [string]$DevicePassword = "silosguard-device-dev"
)

$config = Join-Path $PSScriptRoot "config"

docker run --rm -v "${config}:/mosquitto/config" eclipse-mosquitto:2 sh -c "mosquitto_passwd -b -c /mosquitto/config/passwd silosguard-backend '$BackendPassword' && mosquitto_passwd -b /mosquitto/config/passwd silosguard-device '$DevicePassword'"

Write-Host "Arquivo config/passwd criado."
Write-Host "Usuarios: silosguard-backend (backend/.env) e silosguard-device (firmware)."
Write-Host "ATENCAO: se usou as senhas padrao, sao so de desenvolvimento. Troque antes de expor fora do seu computador."
