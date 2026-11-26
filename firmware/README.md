# Firmware (ESP32-S3)

Sketch: `ESP32_Silo_Monitoramento_SilosGuard/ESP32_Silo_Monitoramento_SilosGuard.ino` (comunicação por MQTT).

- Placa: "ESP32S3 Dev Module" (pacote `esp32` da Espressif, versão 3.x).
- Bibliotecas: PubSubClient, Adafruit SSD1306, Adafruit GFX, DHT sensor library (com Adafruit Unified Sensor), ArduinoJson 7.
- Antes de gravar, edite as constantes do topo do arquivo: Wi-Fi, `MQTT_HOST`, `MQTT_SENHA`, `DEVICE_KEY` e `DEVICE_TOKEN`.
- Ligações: ver o projeto de ligações da ESP32-S3.
- Limites do alarme: vêm das Regras de alerta do painel (recebidas por MQTT e guardadas na memória da placa). Sem regras ativas, valem os limites padrão da seção 3 do arquivo.
- Protocolo, tópicos, segurança e como subir o broker: `../docs/MQTT-implementacao.md`.
