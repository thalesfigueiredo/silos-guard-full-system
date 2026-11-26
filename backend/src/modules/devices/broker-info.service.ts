import os from "os";

import { env } from "../../config/env";

export interface BrokerAddress {
  adapter: string;
  address: string;
}

export interface BrokerInfo {
  enabled: boolean;
  port: number;
  topicPrefix: string;
  // IP(s) da rede local deste computador, para a placa usar em MQTT_HOST.
  addresses: BrokerAddress[];
  // Servidor do MQTT_URL quando ele NÃO é local (broker em outra máquina).
  configuredHost: string | null;
  // true quando o MQTT_URL aponta para localhost: serve ao backend, não à placa.
  brokerIsLocal: boolean;
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "0.0.0.0", ""]);

function parseBrokerUrl(url: string): { host: string; port: number } | null {
  if (!url) {
    return null;
  }

  try {
    const parsed = new URL(url.includes("://") ? url : `mqtt://${url}`);
    const port = parsed.port ? Number(parsed.port) : 1883;
    return { host: parsed.hostname.replace(/^\[|\]$/g, ""), port };
  } catch {
    return null;
  }
}

// IPv4 das placas de rede com acesso à rede local (ignora loopback e endereços
// de link-local 169.254.x.x).
export function listLocalAddresses(
  interfaces: NodeJS.Dict<os.NetworkInterfaceInfo[]> = os.networkInterfaces()
): BrokerAddress[] {
  const found: BrokerAddress[] = [];

  for (const [adapter, infos] of Object.entries(interfaces)) {
    for (const info of infos ?? []) {
      if (info.family !== "IPv4" || info.internal) {
        continue;
      }
      if (info.address.startsWith("169.254.")) {
        continue;
      }
      found.push({ adapter, address: info.address });
    }
  }

  return found;
}

export function buildBrokerInfo(
  url: string,
  topicPrefix: string,
  interfaces?: NodeJS.Dict<os.NetworkInterfaceInfo[]>
): BrokerInfo {
  const parsed = parseBrokerUrl(url);
  const host = parsed?.host ?? "";
  const isLocal = LOCAL_HOSTS.has(host.toLowerCase());

  return {
    enabled: Boolean(parsed),
    port: parsed?.port ?? 1883,
    topicPrefix,
    addresses: listLocalAddresses(interfaces),
    configuredHost: parsed && !isLocal ? host : null,
    brokerIsLocal: Boolean(parsed) && isLocal
  };
}

export function getBrokerInfo(): BrokerInfo {
  return buildBrokerInfo(env.mqtt.url, env.mqtt.topicPrefix);
}
