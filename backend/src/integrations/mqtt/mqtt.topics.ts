import { env } from "../../config/env";

// Tópicos (prefixo configurável em MQTT_TOPIC_PREFIX, padrão "silosguard"):
//
//   <prefixo>/<deviceKey>/readings  placa -> backend  leituras dos sensores (JSON, com o token)
//   <prefixo>/<deviceKey>/status    placa -> backend  "online" / "offline" (retido; "offline" é o last will)
//   <prefixo>/<deviceKey>/config    backend -> placa  intervalo de envio e regras de alerta (JSON, retido)
//   <prefixo>/<deviceKey>/ack       backend -> placa  resultado do processamento de cada leitura (JSON)
export type TopicKind = "readings" | "status" | "config" | "ack";

export function topicFor(deviceKey: string, kind: TopicKind): string {
  return `${env.mqtt.topicPrefix}/${deviceKey}/${kind}`;
}

export function subscriptionTopics(): string[] {
  return [
    `${env.mqtt.topicPrefix}/+/readings`,
    `${env.mqtt.topicPrefix}/+/status`
  ];
}

export function parseTopic(
  topic: string
): { deviceKey: string; kind: string } | null {
  const prefix = `${env.mqtt.topicPrefix}/`;

  if (!topic.startsWith(prefix)) {
    return null;
  }

  const parts = topic.slice(prefix.length).split("/");

  if (parts.length !== 2 || !parts[0]) {
    return null;
  }

  return { deviceKey: parts[0], kind: parts[1] };
}
