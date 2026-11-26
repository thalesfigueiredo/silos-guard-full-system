/*
 * Silos Guard - monitoramento de silo com ESP32-S3 (versão MQTT)
 *
 * A placa lê temperatura, umidade, luz, nível (potenciômetro) e fumaça (MQ-2),
 * decide o alarme sozinha e manda as leituras para o broker Mosquitto.
 *
 * Tópicos (prefixo/DEVICE_KEY/...):
 *   readings  leituras em JSON, com o token
 *   status    "online" ao conectar; o broker publica "offline" se a placa cair
 *   config    intervalo de envio e regras de alerta, vindos do painel
 *   ack       resposta do backend para cada leitura
 *
 * Observações:
 *  - A rede roda numa tarefa separada (núcleo 0), então Wi-Fi ou broker fora do ar
 *    não atrasam o alarme, que é avaliado a cada 2 s.
 *  - Os limites vêm das Regras de alerta do painel e ficam salvos na memória da placa.
 *    Sem regras, valem os limites padrão da seção 3.
 *  - O MQ-2 dá leitura bruta (0-4095, sem ppm) e só vale depois de 2 min de aquecimento.
 *  - O display troca de tela sozinho (valores, gases e rede). Não há botões.
 *
 * Arduino IDE: placa "ESP32S3 Dev Module" (pacote esp32 3.x). Bibliotecas: PubSubClient,
 * Adafruit SSD1306, Adafruit GFX, DHT sensor library (com Adafruit Unified Sensor) e
 * ArduinoJson 7. O .ino precisa ficar numa pasta com o mesmo nome.
 *
 * Ligações (ver o diagrama em docs/entrega):
 *   DHT11 DATA GPIO4 (pull-up 10k) | OLED SDA GPIO8, SCL GPIO9
 *   LDR: 3V3 -> LDR -> GPIO10 -> 10k -> GND
 *   Potenciômetro: pontas em 3V3 e GND, cursor no GPIO5
 *   LED RGB R6 G7 B15 | Buzzer GPIO16
 *   MQ-2: AO no GPIO2 por um divisor (10k em série + 15k ao GND), VCC em 5V
 */

#include <Arduino.h>
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <DHT.h>
#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <Preferences.h>
#include <esp_random.h>
#include <freertos/FreeRTOS.h>
#include <freertos/task.h>
#include <freertos/semphr.h>

// ============================================================
// 1. CONFIGURAÇÃO (edite esta seção)
// ============================================================

const char* WIFI_SSID  = "<SEU_SSID_AQUI>";
const char* WIFI_SENHA = "<SUA_SENHA_AQUI>";

// Broker MQTT (Mosquitto do docker-compose). Use o IP do computador onde o
// Docker roda (o mesmo do backend). Porta 1883, sem criptografia.
// Só o IP, sem "mqtt://" e nunca "localhost" (na placa, localhost é a própria ESP32).
// O painel mostra o IP certo e estas linhas prontas: tela Dispositivos > "Dados do broker".
const char* MQTT_HOST  = "<IP_DO_COMPUTADOR>";
const uint16_t MQTT_PORTA = 1883;

// Conta das placas no broker, criada por mosquitto/criar-usuarios.
// (senha padrão de desenvolvimento: silosguard-device-dev)
const char* MQTT_USUARIO = "silosguard-device";
const char* MQTT_SENHA   = "<SENHA_DAS_PLACAS>";

// Mesmo prefixo do MQTT_TOPIC_PREFIX do backend.
const char* MQTT_PREFIXO = "silosguard";

// Gerados ao cadastrar o dispositivo na tela Dispositivos do painel.
// O token só aparece uma vez, na hora do cadastro.
const char* DEVICE_KEY   = "<DEVICE_KEY>";
const char* DEVICE_TOKEN = "<DEVICE_TOKEN>";

// Intervalo de envio usado até o backend informar o valor cadastrado no silo.
// Para a bancada use 60 s; para o requisito de 15 minutos do projeto, 900 s.
const uint32_t INTERVALO_ENVIO_PADRAO_S = 300;
// Menor intervalo de envio que a placa aceita do painel (o painel define o valor de verdade,
// por silo, na tela Silos). Deve acompanhar READING_INTERVAL_MIN_SECONDS do backend.
const uint32_t INTERVALO_ENVIO_MINIMO_S = 2;

// Opções do hardware
#define LED_ANODO_COMUM  0   // 1 se o LED RGB for de ânodo comum
#define BUZZER_ATIVO     0   // 1 = buzzer ativo (liga com tensão) | 0 = passivo (usa tone)
#define LUZ_INVERTIDA    0   // 1 se o LDR ficou do lado do GND no divisor (valor MENOR com mais luz)
#define USAR_MQ2         1   // 1 = MQ-2 (fumaça) ligado no GPIO2 | 0 = sem o sensor

// ============================================================
// 2. HARDWARE
// ============================================================

#define LARGURA_OLED 128
#define ALTURA_OLED  64

#define PIN_SDA 8
#define PIN_SCL 9

#define PIN_DHT  4
#define DHTTYPE  DHT11   // DHT11 (o seu sensor) | DHT22

#define PIN_LDR        10   // LDR em divisor com resistor de 10k ao GND (ADC1)
#define PIN_MQ2        2    // saída analógica do MQ-2, via divisor 10k + 15k (ADC1)
#define PIN_NIVEL_POT  5    // cursor do potenciômetro (ADC1, lado esquerdo da placa)

#define PIN_RED   6
#define PIN_GREEN 7
#define PIN_BLUE  15

#define PIN_BUZZER 16


// ============================================================
// 3. LIMITES DE ALARME LOCAL
// ============================================================
// Limites padrão: só valem enquanto a placa não tem regras do painel. Quando o painel
// manda regras, elas substituem estes valores e ficam salvas na memória.
// O DHT11 mede a umidade relativa do AR dentro do silo, não a umidade do grão.
// Padrão da umidade: alarme quando fica ABAIXO do limite (grão/ar muito seco).

const float PRE_ALERTA_TEMP = 40.0;   // °C, a partir daqui: alerta
const float LIMITE_TEMP     = 50.0;   // °C, a partir daqui: alarme

const float PRE_ALERTA_UMID = 50.0;   // %, igual ou abaixo: alerta
const float LIMITE_UMID     = 30.0;   // %, igual ou abaixo: alarme

// Luz na escala 0-4095 (os valores originais, 773 e 1023, eram da escala 0-1023)
const int PRE_ALERTA_LUZ = 3100;
const int LIMITE_LUZ     = 4000;

// Gases: leitura bruta 0-4095 (com o divisor o máximo fica perto de 3700), sem ppm.
// Ajuste os limites nas Regras de alerta olhando o valor em ar limpo.
const int PRE_ALERTA_FUMACA = 1800;
const int LIMITE_FUMACA     = 2500;

// Os MQ dão leituras altas logo que ligam. Até o fim deste tempo, não valem para o alarme.
const unsigned long AQUECIMENTO_GAS_MS = 120000;

const unsigned long INTERVALO_LEITURA_LOCAL_MS = 2000;   // sensores, alarme e display

// ============================================================
// 4. TIPOS E VARIÁVEIS
// ============================================================

enum Estado { ESTADO_NORMAL = 0, ESTADO_ALERTA = 1, ESTADO_CRITICO = 2 };

struct Leitura {
  bool  valida;
  bool  dhtOk;
  float temperatura;
  float umidade;
  int   luminosidade;
  bool  nivelOk;
  float nivel;
  bool  fumacaOk;
  int   fumaca;
};

// Regra de alarme (espelha uma Regra de alerta do painel).
enum Metrica : uint8_t { M_TEMPERATURA, M_UMIDADE, M_LUZ, M_NIVEL, M_FUMACA, M_INVALIDA };
enum Condicao : uint8_t { C_MAIOR, C_MENOR, C_MAIOR_IGUAL, C_MENOR_IGUAL, C_INVALIDA };
enum Gravidade : uint8_t { G_INFO, G_ATENCAO, G_CRITICA, G_INVALIDA };

struct Regra {
  Metrica metrica;
  Condicao condicao;
  float limite;
  Gravidade gravidade;
  bool buzzer;   // true = o buzzer apita enquanto esta regra estiver disparada
};

const int MAX_REGRAS = 16;   // o backend envia no máximo 16 (as mais graves primeiro)

Adafruit_SSD1306 display(LARGURA_OLED, ALTURA_OLED, &Wire, -1);
DHT dht(PIN_DHT, DHTTYPE);
bool oledOk = false;

WiFiClient espClient;
PubSubClient mqtt(espClient);

// Tópicos montados no setup() a partir do prefixo e do DEVICE_KEY.
String topicLeituras;
String topicStatus;
String topicConfig;
String topicAck;

// Só a tarefa principal mexe em "atual". A tarefa de rede lê a cópia g_leitura.
Leitura atual   = { false, false, NAN, NAN, 0, false, NAN, false, 0 };
Leitura g_leitura = { false, false, NAN, NAN, 0, false, NAN, false, 0 };
SemaphoreHandle_t g_mutex;

// Regras em uso (protegidas por g_mutexRegras: a tarefa de rede grava, a principal lê).
// Sensores de gás habilitados no painel (por silo). Antes de receber a configuração valem
// a opção USAR_MQ2; depois, o que o painel mandar (guardado na memória).
volatile bool g_fumacaAtivo = USAR_MQ2;
volatile bool g_buzzerPedido = false;   // alguma regra disparada pede o buzzer

Regra g_regras[MAX_REGRAS];
int g_qtdRegras = 0;
// 0 = limites padrão do firmware | 1 = regras do painel | 2 = últimas regras do painel (da memória)
uint8_t g_fonteRegras = 0;
SemaphoreHandle_t g_mutexRegras;
Preferences prefs;

Estado estado = ESTADO_NORMAL;
bool buzzerLigado = false;
int  telaAtual = 0;
const int TOTAL_TELAS = 3;   // valores, gases e rede
const unsigned long TROCA_TELA_MS = 5000;   // as telas se alternam sozinhas
int  dhtFalhas = 0;
unsigned long ultimaLeituraLocal = 0;
unsigned long ultimaTela = 0;
unsigned long ultimaTrocaTela = 0;
bool primeiraLeitura = true;

// Compartilhados entre a tarefa principal e a de rede
volatile bool g_enviarAgora = false;
volatile uint32_t g_intervaloEnvioS = INTERVALO_ENVIO_PADRAO_S;
volatile bool g_configOk = false;
volatile bool g_mqttConectado = false;
// Resultado do último envio: 0 aguardando ack | 200 ok | 4xx erro do backend
// | -1 sem resposta | -2 falha ao publicar
volatile int g_ultimoAck = 0;
volatile unsigned long g_ultimoEnvioOkMs = 0;

// Usados só pela tarefa de rede (incluindo o callback do MQTT)
volatile uint32_t g_seqAguardando = 0;
volatile bool g_ackRecebido = false;
volatile bool g_ackOk = false;
volatile int g_ackCodigo = 0;

// ============================================================
// 5. LED RGB E UTILIDADES
// ============================================================

float arredondar1(float v) {
  return roundf(v * 10.0f) / 10.0f;
}

void setRGB(uint8_t r, uint8_t g, uint8_t b) {
  if (LED_ANODO_COMUM) {
    r = 255 - r;
    g = 255 - g;
    b = 255 - b;
  }
  ledcWrite(PIN_RED, r);
  ledcWrite(PIN_GREEN, g);
  ledcWrite(PIN_BLUE, b);
}

int g_potBruto = 0;   // último valor bruto (0-4095) lido no potenciômetro, para diagnóstico
int g_ldrBruto = 0;   // idem para o LDR
int g_mq2Bruto = 0;   // idem para o MQ-2

int lerMediaAnalogica(uint8_t pino, int amostras) {
  long soma = 0;
  for (int i = 0; i < amostras; i++) {
    soma += analogRead(pino);
    delay(2);
  }
  return (int)(soma / amostras);
}

// ============================================================
// 7. LEITURA DOS SENSORES
// ============================================================

void lerSensores() {

  // Temperatura e umidade (DHT11). Guarda o último valor bom; só marca
  // falha depois de 3 leituras seguidas ruins.
  float t = dht.readTemperature();
  float u = dht.readHumidity();

  // Valor fora de -40 a 80 °C ou de 0 a 100% é leitura corrompida (ou DHTTYPE errado):
  // conta como falha em vez de aparecer na tela.
  if (!isnan(t) && !isnan(u) && (t > 80.0f || t < -40.0f || u > 100.0f || u < 0.0f)) {
    Serial.printf("[DHT] leitura impossivel (T=%.1f U=%.1f): confira DHTTYPE (DHT11 ou DHT22) e a ligacao.\n", t, u);
    t = NAN;
    u = NAN;
  }

  if (!isnan(t) && !isnan(u)) {
    atual.temperatura = t;
    atual.umidade = u;
    atual.dhtOk = true;
    dhtFalhas = 0;
  } else {
    if (dhtFalhas < 100) {
      dhtFalhas++;
    }
    if (dhtFalhas >= 3) {
      atual.dhtOk = false;
    }
  }

  // Luminosidade: LDR no divisor (0-4095; maior = mais luz)
  int luzBruta = lerMediaAnalogica(PIN_LDR, 10);
  g_ldrBruto = luzBruta;
  atual.luminosidade = LUZ_INVERTIDA ? (4095 - luzBruta) : luzBruta;

  // Nível do silo (0-100%): potenciômetro, com média para não oscilar.
  int adc = lerMediaAnalogica(PIN_NIVEL_POT, 16);
  g_potBruto = adc;
  atual.nivel = constrain(adc / 4095.0f * 100.0f, 0.0f, 100.0f);
  atual.nivelOk = true;

  // Fumaça (MQ-2): leitura bruta. Só valem depois do aquecimento e se o sensor
  // está habilitado; antes disso a leitura fica "indisponível" (nula no envio) e as regras
  // de gás não são avaliadas.
  bool aquecido = millis() >= AQUECIMENTO_GAS_MS;
#if USAR_MQ2
  if (g_fumacaAtivo) {
    g_mq2Bruto = lerMediaAnalogica(PIN_MQ2, 8);
    atual.fumaca = g_mq2Bruto;
    atual.fumacaOk = aquecido;
  } else {
    atual.fumacaOk = false;
  }
#else
  atual.fumacaOk = false;
#endif

  atual.valida = true;
}

// ============================================================
// 8. ESTADO DE ALARME
// ============================================================
// NORMAL (verde) -> ALERTA (amarelo, sem buzzer) -> CRITICO (vermelho + buzzer).
// No backend, alerta corresponde à severidade "warning" e crítico a "critical".

// ---------- leitura e aplicação das regras ----------

Metrica metricaDeTexto(const char* texto) {
  if (strcmp(texto, "temperature") == 0) return M_TEMPERATURA;
  if (strcmp(texto, "humidity") == 0) return M_UMIDADE;
  if (strcmp(texto, "luminosity") == 0) return M_LUZ;
  if (strcmp(texto, "level") == 0) return M_NIVEL;
  if (strcmp(texto, "smoke") == 0) return M_FUMACA;
  return M_INVALIDA;
}

Condicao condicaoDeTexto(const char* texto) {
  if (strcmp(texto, "greater_than") == 0) return C_MAIOR;
  if (strcmp(texto, "less_than") == 0) return C_MENOR;
  if (strcmp(texto, "greater_than_or_equal") == 0) return C_MAIOR_IGUAL;
  if (strcmp(texto, "less_than_or_equal") == 0) return C_MENOR_IGUAL;
  return C_INVALIDA;
}

Gravidade gravidadeDeTexto(const char* texto) {
  if (strcmp(texto, "info") == 0) return G_INFO;
  if (strcmp(texto, "warning") == 0) return G_ATENCAO;
  if (strcmp(texto, "critical") == 0) return G_CRITICA;
  return G_INVALIDA;
}

// Converte a lista "rules" em regras, ignorando itens inválidos (no máximo MAX_REGRAS).
int lerRegrasDoJson(JsonArrayConst lista, Regra* saida) {
  int n = 0;

  for (JsonObjectConst item : lista) {
    if (n >= MAX_REGRAS) {
      break;
    }

    Metrica m = metricaDeTexto(item["metric"] | "");
    Condicao c = condicaoDeTexto(item["condition"] | "");
    Gravidade g = gravidadeDeTexto(item["severity"] | "");

    if (m == M_INVALIDA || c == C_INVALIDA || g == G_INVALIDA || !item["threshold"].is<double>()) {
      continue;
    }

    saida[n].metrica = m;
    saida[n].condicao = c;
    saida[n].limite = item["threshold"].as<float>();
    saida[n].gravidade = g;
    // Sem a chave "buzzer" (backend antigo), só as regras críticas apitam.
    saida[n].buzzer = item["buzzer"].is<bool>() ? item["buzzer"].as<bool>() : (g == G_CRITICA);
    n++;
  }

  return n;
}

void aplicarRegras(const Regra* novas, int qtd, uint8_t fonte) {
  xSemaphoreTake(g_mutexRegras, portMAX_DELAY);
  for (int i = 0; i < qtd; i++) {
    g_regras[i] = novas[i];
  }
  g_qtdRegras = qtd;
  g_fonteRegras = fonte;
  xSemaphoreGive(g_mutexRegras);
}

// Limites padrão da seção 3, na mesma forma das regras do painel.
void carregarRegrasPadrao() {
  const Regra padrao[] = {
    { M_TEMPERATURA, C_MAIOR_IGUAL, (float)PRE_ALERTA_TEMP, G_ATENCAO, false },
    { M_TEMPERATURA, C_MAIOR_IGUAL, (float)LIMITE_TEMP,     G_CRITICA, true },
    { M_UMIDADE,     C_MENOR_IGUAL, (float)PRE_ALERTA_UMID, G_ATENCAO, false },
    { M_UMIDADE,     C_MENOR_IGUAL, (float)LIMITE_UMID,     G_CRITICA, true },
    { M_LUZ,         C_MAIOR_IGUAL, (float)PRE_ALERTA_LUZ,  G_ATENCAO, false },
    { M_LUZ,         C_MAIOR_IGUAL, (float)LIMITE_LUZ,      G_CRITICA, true },
    { M_FUMACA,      C_MAIOR_IGUAL, (float)PRE_ALERTA_FUMACA, G_ATENCAO, false },
    { M_FUMACA,      C_MAIOR_IGUAL, (float)LIMITE_FUMACA,     G_CRITICA, true }
  };

  aplicarRegras(padrao, (int)(sizeof(padrao) / sizeof(padrao[0])), 0);
}

// Guarda as regras na memória da placa (só grava se mudou, para poupar a flash).
void salvarRegras(const String& json) {
  prefs.begin("silosguard", false);
  String guardado = prefs.getString("regras", "");
  if (guardado != json) {
    prefs.putString("regras", json);
  }
  prefs.end();
}

// Na partida: começa com o padrão e, se houver regras guardadas do painel, usa essas.
void iniciarRegras() {
  carregarRegrasPadrao();

  // Sensores de gás: usa o que o painel mandou da última vez (se houver).
  prefs.begin("silosguard", false);
  g_fumacaAtivo = USAR_MQ2 && prefs.getBool("fumaca", USAR_MQ2);
  prefs.end();

  prefs.begin("silosguard", false);
  String guardado = prefs.getString("regras", "");
  prefs.end();

  if (guardado.length() == 0) {
    return;
  }

  JsonDocument doc;
  if (deserializeJson(doc, guardado)) {
    return;
  }

  Regra lidas[MAX_REGRAS];
  int n = lerRegrasDoJson(doc.as<JsonArrayConst>(), lidas);

  if (n > 0) {
    aplicarRegras(lidas, n, 2);
    Serial.printf("[REGRAS] %d regra(s) do painel carregadas da memoria.\n", n);
  }
}

// ---------- avaliação ----------

// Valor da medida do jeito que vai para o backend (1 casa decimal), para a placa e o
// painel decidirem igual. Falso se o sensor está com falha.
bool valorDaMetrica(Metrica metrica, float& valor) {
  switch (metrica) {
    case M_TEMPERATURA:
      if (!atual.dhtOk) return false;
      valor = arredondar1(atual.temperatura);
      return true;
    case M_UMIDADE:
      if (!atual.dhtOk) return false;
      valor = arredondar1(atual.umidade);
      return true;
    case M_LUZ:
      valor = (float)atual.luminosidade;
      return true;
    case M_NIVEL:
      if (!atual.nivelOk) return false;
      valor = arredondar1(atual.nivel);
      return true;
    case M_FUMACA:
      if (!atual.fumacaOk) return false;
      valor = (float)atual.fumaca;
      return true;
    default:
      return false;
  }
}

// Mesma comparação do backend (maior/menor são estritos).
bool condicaoAtendida(float valor, Condicao condicao, float limite) {
  switch (condicao) {
    case C_MAIOR:       return valor > limite;
    case C_MENOR:       return valor < limite;
    case C_MAIOR_IGUAL: return valor >= limite;
    case C_MENOR_IGUAL: return valor <= limite;
    default:            return false;
  }
}

Estado calcularEstado() {
  if (!atual.valida) {
    g_buzzerPedido = false;
    return ESTADO_NORMAL;
  }

  bool critico = false;
  bool alerta = false;
  bool buzzer = false;

  // Sensor sem leitura válida não entra na avaliação (evita alarme falso).
  xSemaphoreTake(g_mutexRegras, portMAX_DELAY);
  for (int i = 0; i < g_qtdRegras; i++) {
    float valor;

    if (!valorDaMetrica(g_regras[i].metrica, valor)) {
      continue;
    }

    if (!condicaoAtendida(valor, g_regras[i].condicao, g_regras[i].limite)) {
      continue;
    }

    if (g_regras[i].gravidade == G_CRITICA) {
      critico = true;
      if (g_regras[i].buzzer) buzzer = true;
    } else if (g_regras[i].gravidade == G_ATENCAO) {
      alerta = true;
      if (g_regras[i].buzzer) buzzer = true;
    }
  }
  xSemaphoreGive(g_mutexRegras);
  g_buzzerPedido = buzzer;

  if (critico) {
    return ESTADO_CRITICO;
  }
  return alerta ? ESTADO_ALERTA : ESTADO_NORMAL;
}

const char* textoEstado() {
  if (estado == ESTADO_CRITICO) return "ALARME";
  if (estado == ESTADO_ALERTA) return "ALERTA";
  return "OK";
}

void avaliarEstado() {
  Estado novo = calcularEstado();

  if (novo != estado) {
    if (novo == ESTADO_CRITICO) {
      g_enviarAgora = true;     // avisa o painel na hora, sem esperar o intervalo
    }
    estado = novo;
  }
}

// Copia a leitura atual para a tarefa de rede.
void publicarLeitura() {
  xSemaphoreTake(g_mutex, portMAX_DELAY);
  g_leitura = atual;
  xSemaphoreGive(g_mutex);
}

void atualizarSaidas() {
  // LED
  if (estado == ESTADO_CRITICO) {
    setRGB(255, 0, 0);
  } else if (estado == ESTADO_ALERTA) {
    setRGB(255, 140, 0);
  } else if (WiFi.status() == WL_CONNECTED) {
    setRGB(0, 255, 0);
  } else {
    setRGB(0, 0, 255);  // normal, mas sem Wi-Fi
  }

  // Buzzer: apita intermitente (500 ms) enquanto alguma regra disparada pedir o buzzer
  // (padrão: só as críticas). Só para quando a condição some.
  bool deveLigar = (estado != ESTADO_NORMAL) && g_buzzerPedido && ((millis() / 500) % 2 == 0);

  if (deveLigar != buzzerLigado) {
    buzzerLigado = deveLigar;
    if (BUZZER_ATIVO) {
      digitalWrite(PIN_BUZZER, deveLigar ? HIGH : LOW);
    } else if (deveLigar) {
      tone(PIN_BUZZER, 2000);
    } else {
      noTone(PIN_BUZZER);
    }
  }
}

// ============================================================
// 9. DISPLAY OLED (2 telas, alternam sozinhas)
// ============================================================

void desenharTela() {
  if (!oledOk) {
    return;
  }

  display.clearDisplay();
  display.setTextColor(SSD1306_WHITE);
  display.setTextSize(1);
  display.setCursor(0, 0);

  if (telaAtual == 0) {
    display.print("SILO ");
    display.print(textoEstado());
    display.print(" ");
    display.print(WiFi.status() == WL_CONNECTED ? "W+" : "W-");
    display.print(" ");
    display.print(g_mqttConectado ? "M+" : "M-");

    display.setCursor(0, 14);
    display.print("Temp: ");
    if (atual.dhtOk) {
      display.print(atual.temperatura, 1);
      display.print(" C");
    } else {
      display.print("-- (DHT)");
    }

    display.setCursor(0, 25);
    display.print("Umid: ");
    if (atual.dhtOk) {
      display.print(atual.umidade, 1);
      display.print(" %");
    } else {
      display.print("-- (DHT)");
    }

    display.setCursor(0, 36);
    display.print("Luz:  ");
    display.print(atual.luminosidade);

    display.setCursor(0, 47);
    display.print("Nivel: ");
    if (atual.nivelOk) {
      display.print(atual.nivel, 1);
      display.print(" %");
    } else {
      display.print("--");
    }

  } else if (telaAtual == 1) {
    display.print("GASES ");
    display.print(textoEstado());

    display.setCursor(0, 14);
    display.print("Fumaca (MQ-2): ");
#if USAR_MQ2
    if (!g_fumacaAtivo) {
      display.print("desab.");
    } else if (atual.fumacaOk) {
      display.print(atual.fumaca);
    } else {
      display.print("aquec.");
    }
#else
    display.print("sem");
#endif

    display.setCursor(0, 41);
    display.print("Leitura bruta 0-4095");
    display.setCursor(0, 52);
    display.print(millis() < AQUECIMENTO_GAS_MS ? "Aquecendo os sensores" : "Sensores aquecidos");
  } else {
    display.println("REDE");

    display.setCursor(0, 14);
    display.print("IP: ");
    if (WiFi.status() == WL_CONNECTED) {
      display.print(WiFi.localIP().toString().c_str());
    } else {
      display.print("sem Wi-Fi");
    }

    display.setCursor(0, 25);
    display.print("MQTT: ");
    display.print(g_mqttConectado ? "conectado" : "desconectado");

    display.setCursor(0, 36);
    display.print("Envio: ");
    int ack = g_ultimoAck;
    if (ack == 0) {
      display.print("aguardando");
    } else if (ack == 200) {
      display.print("ok");
    } else if (ack > 0) {
      display.print("erro ");
      display.print(ack);
    } else if (ack == -1) {
      display.print("sem ack");
    } else {
      display.print("falhou");
    }

    // Cfg: configuração do painel | Reg: regras do alarme (pad = padrão do firmware,
    // N = regras do painel, N* = últimas regras guardadas na memória)
    display.setCursor(0, 47);
    if (g_configOk) {
      display.print("Cfg ok ");
      display.print((unsigned long)g_intervaloEnvioS);
      display.print("s ");
    } else {
      display.print("Cfg pend. ");
    }
    display.print("Reg:");
    if (g_fonteRegras == 0) {
      display.print("pad");
    } else {
      display.print(g_qtdRegras);
      if (g_fonteRegras == 2) {
        display.print("*");
      }
    }
  }

  display.display();
}

// ============================================================
// 10. COMUNICAÇÃO COM O BACKEND (MQTT)
// ============================================================

void montarTopicos() {
  String base = String(MQTT_PREFIXO) + "/" + DEVICE_KEY + "/";
  topicLeituras = base + "readings";
  topicStatus   = base + "status";
  topicConfig   = base + "config";
  topicAck      = base + "ack";
}

// Mensagens recebidas do backend (executa dentro de mqtt.loop(), na tarefa de rede).
void aoReceberMensagem(char* topico, byte* payload, unsigned int tamanho) {
  JsonDocument doc;
  if (deserializeJson(doc, payload, tamanho)) {
    return;  // JSON inválido: ignora
  }

  String t(topico);

  if (t == topicConfig) {
    // Intervalo de envio, definido no painel.
    if (!doc["readingIntervalSeconds"].isNull()) {
      uint32_t segundos = doc["readingIntervalSeconds"].as<uint32_t>();
      if (segundos < INTERVALO_ENVIO_MINIMO_S) {
        segundos = INTERVALO_ENVIO_MINIMO_S;
      }
      g_intervaloEnvioS = segundos;
    }

    // Sensores de gás habilitados no painel para este silo (guardado na memória).
    if (doc["sensors"].is<JsonObject>()) {
      bool fu = USAR_MQ2 && (doc["sensors"]["smoke"] | false);
      g_fumacaAtivo = fu;
      prefs.begin("silosguard", false);
      if (prefs.getBool("fumaca", USAR_MQ2) != fu) prefs.putBool("fumaca", fu);
      prefs.end();
      Serial.printf("[SENSORES] fumaca(MQ-2)=%s\n", fu ? "ligado" : "desligado");
    }

    g_configOk = true;
    Serial.print("[CONFIG] intervalo=");
    Serial.print((unsigned long)g_intervaloEnvioS);
    Serial.println(" s");

    // Regras de alerta do painel: viram o alarme local. Sem a chave "rules" (backend
    // antigo) nada muda; com a lista vazia, volta ao padrão do firmware.
    if (doc["rules"].is<JsonArray>()) {
      Regra lidas[MAX_REGRAS];
      int n = lerRegrasDoJson(doc["rules"].as<JsonArrayConst>(), lidas);

      if (n > 0) {
        aplicarRegras(lidas, n, 1);

        String json;
        serializeJson(doc["rules"], json);
        salvarRegras(json);

        Serial.printf("[REGRAS] %d regra(s) do painel em uso.\n", n);
      } else {
        carregarRegrasPadrao();
        salvarRegras("");
        Serial.println("[REGRAS] nenhuma regra ativa no painel: usando os limites padrao.");
      }
    }

  } else if (t == topicAck) {
    bool ok = doc["ok"] | false;

    if (!doc["seq"].isNull() && doc["seq"].as<uint32_t>() == g_seqAguardando) {
      g_ackOk = ok;
      g_ackCodigo = doc["code"] | 0;
      g_ackRecebido = true;
    }

    if (!ok) {
      Serial.print("[ACK] erro ");
      Serial.print(doc["code"] | 0);
      Serial.print(": ");
      Serial.println(doc["message"] | "");
    }
  }
}

// Conecta ao broker com last will: se a placa cair, o broker publica "offline".
bool conectarMqtt() {
  String clientId = String("silosguard-") + DEVICE_KEY;

  bool ok = mqtt.connect(clientId.c_str(), MQTT_USUARIO, MQTT_SENHA,
                         topicStatus.c_str(), 1, true, "offline");

  if (!ok) {
    Serial.print("[MQTT] falha ao conectar, estado=");
    Serial.println(mqtt.state());  // 4 = usuário/senha errados, 5 = não autorizado
    g_mqttConectado = false;
    return false;
  }

  mqtt.subscribe(topicConfig.c_str(), 1);
  mqtt.subscribe(topicAck.c_str(), 1);
  mqtt.publish(topicStatus.c_str(), "online", true);

  g_mqttConectado = true;
  Serial.println("[MQTT] conectado");
  return true;
}

String montarPayload(const Leitura& l, uint32_t seq) {
  JsonDocument doc;

  doc["token"] = DEVICE_TOKEN;
  doc["seq"] = seq;

  if (l.dhtOk) {
    doc["temperature"] = arredondar1(l.temperatura);
    doc["humidity"] = arredondar1(l.umidade);
  } else {
    doc["temperature"] = nullptr;
    doc["humidity"] = nullptr;
  }

  doc["luminosity"] = l.luminosidade;

  if (l.fumacaOk) {
    doc["smoke"] = l.fumaca;
  } else {
    doc["smoke"] = nullptr;
  }

  if (l.nivelOk) {
    doc["level"] = arredondar1(l.nivel);
  } else {
    doc["level"] = nullptr;
  }

  String corpo;
  serializeJson(doc, corpo);
  return corpo;
}

// Tarefa de rede (núcleo 0): Wi-Fi, MQTT e envio das leituras.
// Separada do laço principal para a rede não atrasar o alarme.
void tarefaRede(void* parametro) {
  (void)parametro;
  unsigned long ultimaTentativaWifi = 0;
  unsigned long ultimaTentativaMqtt = 0;
  unsigned long proximoEnvio = 0;
  unsigned long ultimoEnvioTentado = 0;
  unsigned long envioPublicadoEm = 0;
  bool aguardandoAck = false;

  // O número da leitura começa aleatório, para não repetir após um reinício.
  uint32_t seq = 1000 + (esp_random() % 900000000UL);

  mqtt.setServer(MQTT_HOST, MQTT_PORTA);
  mqtt.setCallback(aoReceberMensagem);
  mqtt.setBufferSize(2048);  // o padrão (256) é pequeno: leitura com token e configuração com até 16 regras
  mqtt.setKeepAlive(30);     // o broker percebe a queda em ~45 s
  mqtt.setSocketTimeout(5);

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_SENHA);
  ultimaTentativaWifi = millis();

  for (;;) {
    unsigned long agora = millis();

    // Sem Wi-Fi: tenta de novo a cada 15 s
    if (WiFi.status() != WL_CONNECTED) {
      g_mqttConectado = false;
      if (agora - ultimaTentativaWifi >= 15000) {
        Serial.println("[WIFI] Tentando reconectar...");
        WiFi.disconnect();
        WiFi.begin(WIFI_SSID, WIFI_SENHA);
        ultimaTentativaWifi = agora;
      }
      vTaskDelay(pdMS_TO_TICKS(500));
      continue;
    }

    // Sem broker: tenta de novo a cada 5 s
    if (!mqtt.connected()) {
      g_mqttConectado = false;
      aguardandoAck = false;
      if (ultimaTentativaMqtt == 0 || agora - ultimaTentativaMqtt >= 5000) {
        ultimaTentativaMqtt = agora;
        conectarMqtt();
      }
      vTaskDelay(pdMS_TO_TICKS(200));
      continue;
    }

    mqtt.loop();  // recebe config/ack e mantém a conexão viva

    // Resultado do último envio (ack do backend)
    if (aguardandoAck) {
      if (g_ackRecebido) {
        g_ackRecebido = false;
        aguardandoAck = false;

        if (g_ackOk) {
          g_ultimoAck = 200;
          g_ultimoEnvioOkMs = millis();
          proximoEnvio = millis() + (unsigned long)g_intervaloEnvioS * 1000UL;
        } else {
          g_ultimoAck = g_ackCodigo > 0 ? g_ackCodigo : 400;
          proximoEnvio = millis() + 30000UL;
        }
      } else if (agora - envioPublicadoEm > 10000) {
        aguardandoAck = false;
        g_ultimoAck = -1;   // sem resposta do backend
        proximoEnvio = millis() + 30000UL;
      }
    }

    // Envio: no intervalo, ou na hora (alarme novo), com no mínimo 5 s entre envios
    bool devido = (long)(agora - proximoEnvio) >= 0;
    bool forcado = g_enviarAgora && (ultimoEnvioTentado == 0 || agora - ultimoEnvioTentado >= 5000);

    if (!aguardandoAck && (devido || forcado)) {
      Leitura copia;
      xSemaphoreTake(g_mutex, portMAX_DELAY);
      copia = g_leitura;
      xSemaphoreGive(g_mutex);

      if (copia.valida) {
        g_enviarAgora = false;
        ultimoEnvioTentado = millis();

        seq++;
        g_seqAguardando = seq;
        g_ackRecebido = false;

        String corpo = montarPayload(copia, seq);
        bool publicou = mqtt.publish(topicLeituras.c_str(), corpo.c_str());

        Serial.print("[MQTT] leitura #");
        Serial.print(seq);
        Serial.println(publicou ? " enviada" : " FALHOU ao publicar");

        if (publicou) {
          aguardandoAck = true;
          envioPublicadoEm = millis();
          g_ultimoAck = 0;
        } else {
          g_ultimoAck = -2;
          proximoEnvio = millis() + 30000UL;
        }
      }
    }

    vTaskDelay(pdMS_TO_TICKS(50));
  }
}

// ============================================================
// 11. SETUP
// ============================================================

void setup() {
  Serial.begin(115200);
  delay(200);

  pinMode(PIN_LDR, INPUT);
  pinMode(PIN_NIVEL_POT, INPUT);
  pinMode(PIN_MQ2, INPUT);

  pinMode(PIN_BUZZER, OUTPUT);
  digitalWrite(PIN_BUZZER, LOW);

  ledcAttach(PIN_RED, 5000, 8);
  ledcAttach(PIN_GREEN, 5000, 8);
  ledcAttach(PIN_BLUE, 5000, 8);
  setRGB(0, 0, 0);

  dht.begin();

  Wire.begin(PIN_SDA, PIN_SCL);
  oledOk = display.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  if (!oledOk) {
    // Segue sem display: alarme e envio de dados continuam funcionando.
    Serial.println("Erro ao inicializar OLED (seguindo sem display).");
  }

  montarTopicos();
  g_mutex = xSemaphoreCreateMutex();
  g_mutexRegras = xSemaphoreCreateMutex();
  iniciarRegras();

  xTaskCreatePinnedToCore(tarefaRede, "rede", 8192, NULL, 1, NULL, 0);

  Serial.println("--------------------------------");
  Serial.println("Silos Guard - ESP32-S3 iniciado (MQTT)");
  Serial.println("Nivel: potenciometro");
  Serial.printf("Fumaca: MQ-2 %s (aquecimento de %lu s; o painel liga e desliga)\n", g_fumacaAtivo ? "ligado" : "desligado", AQUECIMENTO_GAS_MS / 1000);
  Serial.println("--------------------------------");
}

// ============================================================
// 12. LOOP PRINCIPAL (sensores, alarme, display)
// ============================================================

void loop() {
  unsigned long agora = millis();

  if (ultimaLeituraLocal == 0 || agora - ultimaLeituraLocal >= INTERVALO_LEITURA_LOCAL_MS) {
    ultimaLeituraLocal = agora;

    lerSensores();
    avaliarEstado();
    publicarLeitura();

    if (primeiraLeitura) {
      primeiraLeitura = false;
      g_enviarAgora = true;   // a primeira leitura vai ao painel sem esperar o intervalo
    }

    Serial.printf(
      "[LEITURA] T=%.1f U=%.1f Luz=%d Nivel=%.1f%% Estado=%s\n",
      atual.temperatura, atual.umidade, atual.luminosidade, atual.nivel, textoEstado()
    );
    // Diagnóstico das entradas analógicas: o potenciômetro deve variar de 0 a 4095
    // ao girar de uma ponta à outra; o LDR varia com a luz.
    Serial.printf("[ADC] pot(GPIO%d)=%d  ldr(GPIO%d)=%d  mq2(GPIO%d)=%d%s\n",
                  PIN_NIVEL_POT, g_potBruto, PIN_LDR, g_ldrBruto,
                  PIN_MQ2, g_mq2Bruto,
                  millis() < AQUECIMENTO_GAS_MS ? "  (MQ-2 aquecendo)" : "");
  }

  atualizarSaidas();

  if (agora - ultimaTrocaTela >= TROCA_TELA_MS) {
    ultimaTrocaTela = agora;
    telaAtual = (telaAtual + 1) % TOTAL_TELAS;
  }

  if (agora - ultimaTela >= 300) {
    ultimaTela = agora;
    desenharTela();
  }

  delay(10);
}
