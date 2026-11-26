import { connect, MqttClient } from "mqtt";

import { env } from "../../config/env";
import { authenticateDevice } from "../../modules/devices/device-auth.service";
import {
  parseReadingPayload,
  registerDeviceReading
} from "../../modules/devices/device-reading.service";
import { Device } from "../../modules/devices/device.model";
import {
  buildDeviceConfig,
  serializeDeviceConfig
} from "../../modules/devices/device-config.service";
import { parseTopic, subscriptionTopics, topicFor } from "./mqtt.topics";

let client: MqttClient | null = null;
let wasConnected = false;
let lastErrorMessage = "";
let lastErrorAt = 0;

const MAX_PAYLOAD_BYTES = 4096;

// Última leitura (seq) aceita por dispositivo, para ignorar reenvios: a placa
// reenvia a mesma leitura se o ack se perder, e não queremos gravar duas vezes.
const lastSeqByDevice = new Map<number, number>();

// Mensagens do mesmo dispositivo são processadas uma de cada vez, na ordem
// em que chegaram (evita "offline" ser processado antes de um "online" anterior).
const queues = new Map<string, Promise<void>>();

function log(message: string): void {
  console.log(`[MQTT] ${message}`);
}

function logError(message: string, error?: unknown): void {
  const detail = error instanceof Error ? error.message : error ?? "";
  console.error(`[MQTT] ${message}`, detail);
}

function serial(key: string, task: () => Promise<void>): void {
  const previous = queues.get(key) ?? Promise.resolve();

  const next: Promise<void> = previous
    .then(task)
    .catch((error) => logError(`Erro ao processar mensagem de ${key}`, error))
    .finally(() => {
      if (queues.get(key) === next) {
        queues.delete(key);
      }
    });

  queues.set(key, next);
}

export function isMqttEnabled(): boolean {
  return env.mqtt.url !== "";
}

export function isMqttConnected(): boolean {
  return client !== null && client.connected;
}

function publish(topic: string, payload: string, retain: boolean): void {
  if (!client || !client.connected) {
    return;
  }

  client.publish(topic, payload, { qos: 1, retain }, (error) => {
    if (error) {
      logError(`Falha ao publicar em ${topic}`, error);
    }
  });
}

function publishAck(deviceKey: string, body: Record<string, unknown>): void {
  publish(topicFor(deviceKey, "ack"), JSON.stringify(body), false);
}

// ----------------------------------------------------------------------
// Leituras (placa -> backend)
// ----------------------------------------------------------------------
async function handleReading(deviceKey: string, payload: Buffer): Promise<void> {
  let body: Record<string, unknown>;

  try {
    const parsed: unknown = JSON.parse(payload.toString("utf8"));

    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("o JSON deve ser um objeto");
    }

    body = parsed as Record<string, unknown>;
  } catch {
    logError(`Leitura de ${deviceKey} ignorada: JSON inválido.`);
    publishAck(deviceKey, { ok: false, code: 400, message: "JSON inválido." });
    return;
  }

  const seq = Number.isInteger(body.seq) ? (body.seq as number) : undefined;
  const token = typeof body.token === "string" ? body.token : "";

  const auth = await authenticateDevice(deviceKey, token);

  if (!auth.ok) {
    // O motivo exato fica só no log do servidor; o ack é genérico para não
    // revelar quais deviceKeys existem.
    logError(`Leitura de ${deviceKey} recusada: ${auth.message}`);
    publishAck(deviceKey, {
      ok: false,
      seq,
      code: 401,
      message: "DeviceKey ou token inválido."
    });
    return;
  }

  const device = auth.device;

  device.lastSeenAt = new Date();
  await device.save();

  if (seq !== undefined && lastSeqByDevice.get(device.id) === seq) {
    publishAck(deviceKey, { ok: true, seq, duplicate: true });
    return;
  }

  const parsed = parseReadingPayload(body);

  if (!parsed.ok) {
    publishAck(deviceKey, { ok: false, seq, code: 400, message: parsed.message });
    return;
  }

  const reading = await registerDeviceReading(device.siloId, parsed.data);

  if (seq !== undefined) {
    lastSeqByDevice.set(device.id, seq);
  }

  publishAck(deviceKey, { ok: true, seq, readingId: reading.id });
}

// ----------------------------------------------------------------------
// Presença (placa -> backend): "online" ao conectar; "offline" é o last will
// que o broker publica quando a conexão cai.
// ----------------------------------------------------------------------
async function handleStatus(deviceKey: string, payload: Buffer): Promise<void> {
  const state = payload.toString("utf8").trim().toLowerCase();

  if (state !== "online" && state !== "offline") {
    return; // inclui a mensagem vazia que limpa o status retido
  }

  const device = await Device.findOne({ where: { deviceKey } });

  if (!device || device.status !== "active") {
    return;
  }

  device.mqttConnected = state === "online";
  device.mqttStatusAt = new Date();

  if (state === "online") {
    device.lastSeenAt = new Date();
  }

  await device.save();
  log(`${device.name} (${deviceKey}): ${state}`);

  if (state === "online") {
    await publishDeviceConfig(device);
  }
}

// ----------------------------------------------------------------------
// Configuração (backend -> placa)
// ----------------------------------------------------------------------
export async function publishDeviceConfig(
  device: Pick<Device, "deviceKey" | "siloId">
): Promise<void> {
  const config = await buildDeviceConfig(device.siloId);

  if (!config) {
    return;
  }

  // Retida: a placa recebe a configuração (e as regras de alerta do silo)
  // assim que se conecta.
  publish(topicFor(device.deviceKey, "config"), serializeDeviceConfig(config), true);
}

export async function publishSiloConfig(siloId: number): Promise<void> {
  try {
    if (!isMqttConnected()) {
      return;
    }

    const devices = await Device.findAll({
      where: { siloId, status: "active" }
    });

    for (const device of devices) {
      await publishDeviceConfig(device);
    }
  } catch (error) {
    logError(`Falha ao publicar a configuração do silo ${siloId}`, error);
  }
}

// Apaga as mensagens retidas de um dispositivo removido.
export function clearDeviceTopics(deviceKey: string): void {
  publish(topicFor(deviceKey, "config"), "", true);
  publish(topicFor(deviceKey, "status"), "", true);
}

// ----------------------------------------------------------------------
// Conexão com o broker
// ----------------------------------------------------------------------
function dispatch(topic: string, payload: Buffer): void {
  const parsed = parseTopic(topic);

  if (!parsed) {
    return;
  }

  if (payload.length > MAX_PAYLOAD_BYTES) {
    logError(`Mensagem de ${parsed.deviceKey} ignorada: maior que ${MAX_PAYLOAD_BYTES} bytes.`);
    return;
  }

  if (parsed.kind === "readings") {
    serial(parsed.deviceKey, () => handleReading(parsed.deviceKey, payload));
  } else if (parsed.kind === "status") {
    serial(parsed.deviceKey, () => handleStatus(parsed.deviceKey, payload));
  }
}

export function startMqtt(): void {
  if (!isMqttEnabled()) {
    log("Desativado (defina MQTT_URL no .env para ativar).");
    return;
  }

  client = connect(env.mqtt.url, {
    clientId: env.mqtt.clientId,
    username: env.mqtt.username || undefined,
    password: env.mqtt.password || undefined,
    reconnectPeriod: 5000,
    connectTimeout: 10000,
    clean: true,
    resubscribe: false
  });

  client.on("connect", () => {
    wasConnected = true;
    lastErrorMessage = "";
    log(`Conectado ao broker ${env.mqtt.url}`);

    client?.subscribe(subscriptionTopics(), { qos: 1 }, (error) => {
      if (error) {
        logError("Falha ao assinar os tópicos", error);
      } else {
        log(`Assinando ${subscriptionTopics().join(" e ")}`);
      }
    });
  });

  client.on("close", () => {
    if (wasConnected) {
      wasConnected = false;
      log("Conexão com o broker encerrada; tentando reconectar...");
    }
  });

  // Mostra o mesmo erro no máximo uma vez por minuto (broker fora do ar
  // geraria uma linha a cada 5 s).
  client.on("error", (error) => {
    const now = Date.now();

    if (error.message !== lastErrorMessage || now - lastErrorAt > 60000) {
      lastErrorMessage = error.message;
      lastErrorAt = now;
      logError("Erro de conexão com o broker", error);
    }
  });

  client.on("message", (topic, payload) => dispatch(topic, payload));
}

export async function stopMqtt(): Promise<void> {
  if (!client) {
    return;
  }

  const current = client;
  client = null;

  await new Promise<void>((resolve) => current.end(false, {}, () => resolve()));
}
