import { AlertRule } from "../alert-rules/alert-rule.model";
import { Silo } from "../silos/silo.model";

// A placa guarda no máximo 16 regras. Se o silo tiver mais, vão as mais graves
// primeiro (críticas, depois atenção, depois informativas).
export const MAX_DEVICE_RULES = 16;

// Limite de tamanho da mensagem de configuração (o buffer MQTT da placa é de 2048 bytes,
// já contando o tópico e o cabeçalho do pacote).
export const MAX_CONFIG_BYTES = 1900;

export interface DeviceRuleConfig {
  metric: string;
  condition: string;
  threshold: number;
  severity: string;
  buzzer: boolean;
}

export interface DeviceConfigPayload {
  siloId: number;
  siloName?: string;
  readingIntervalSeconds: number;
  sensors: { smoke: boolean };
  rules: DeviceRuleConfig[];
}

const SEVERITY_ORDER: Record<string, number> = {
  critical: 0,
  warning: 1,
  info: 2
};

// Configuração que a placa de um silo recebe: intervalo de envio
// e as regras de alerta ATIVAS, que a placa usa para o alarme local.
// É a mesma para o REST (GET /api/device-config) e para o MQTT (tópico config).
export async function buildDeviceConfig(
  siloId: number
): Promise<DeviceConfigPayload | null> {
  const silo = await Silo.findByPk(siloId);

  if (!silo) {
    return null;
  }

  const rules = await AlertRule.findAll({
    where: { siloId, isActive: true },
    order: [["id", "ASC"]]
  });

  rules.sort(
    (a, b) =>
      (SEVERITY_ORDER[a.severity] ?? 3) - (SEVERITY_ORDER[b.severity] ?? 3) ||
      a.id - b.id
  );

  if (rules.length > MAX_DEVICE_RULES) {
    console.warn(
      `[CONFIG] Silo ${siloId} tem ${rules.length} regras ativas; a placa recebe só as ${MAX_DEVICE_RULES} mais graves.`
    );
  }

  return {
    siloId: silo.id,
    siloName: silo.name,
    readingIntervalSeconds: silo.readingIntervalSeconds,
    sensors: { smoke: silo.smokeEnabled },
    rules: rules.slice(0, MAX_DEVICE_RULES).map((rule) => ({
      metric: rule.metric,
      condition: rule.condition,
      threshold: Number(rule.threshold),
      severity: rule.severity,
      buzzer: rule.buzzer
    }))
  };
}

// Serializa a configuração garantindo que cabe no buffer da placa: se passar do limite,
// tira primeiro o nome do silo (a placa não usa) e depois as regras menos graves.
export function serializeDeviceConfig(config: DeviceConfigPayload): string {
  const copy: DeviceConfigPayload = { ...config, rules: [...config.rules] };
  let json = JSON.stringify(copy);

  if (Buffer.byteLength(json) > MAX_CONFIG_BYTES) {
    delete copy.siloName;
    json = JSON.stringify(copy);
  }

  while (Buffer.byteLength(json) > MAX_CONFIG_BYTES && copy.rules.length > 0) {
    copy.rules.pop();
    json = JSON.stringify(copy);
  }

  return json;
}
