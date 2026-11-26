import { SensorReading } from "../sensor-readings/sensor-reading.model";
import { evaluateReadingAgainstAlertRules } from "../alerts/alert.service";

export interface ParsedReading {
  temperature: number | null;
  humidity: number | null;
  luminosity: number | null;
  level: number | null;
  smoke: number | null;
  measuredAt: Date;
}

export type ParseReadingResult =
  | { ok: true; data: ParsedReading }
  | { ok: false; message: string };

function parseOptionalNumber(
  value: unknown
): number | null | undefined {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    return undefined;
  }

  return parsed;
}

// Valida o corpo de uma leitura. Vale para o REST (corpo da requisição)
// e para o MQTT (payload da mensagem), com as mesmas regras e mensagens.
export function parseReadingPayload(
  body: Record<string, unknown>
): ParseReadingResult {
  const temperature = parseOptionalNumber(body.temperature);
  const humidity = parseOptionalNumber(body.humidity);
  const luminosity = parseOptionalNumber(body.luminosity);
  const level = parseOptionalNumber(body.level);
  const smoke = parseOptionalNumber(body.smoke);

  if (
    temperature === undefined ||
    humidity === undefined ||
    luminosity === undefined ||
    level === undefined ||
    smoke === undefined
  ) {
    return {
      ok: false,
      message: "Os valores dos sensores devem ser numéricos."
    };
  }

  if (humidity !== null && (humidity < 0 || humidity > 100)) {
    return { ok: false, message: "A umidade deve estar entre 0 e 100." };
  }

  if (level !== null && (level < 0 || level > 100)) {
    return { ok: false, message: "O nível deve estar entre 0 e 100." };
  }

  const measuredAt = body.measuredAt
    ? new Date(body.measuredAt as string)
    : new Date();

  if (Number.isNaN(measuredAt.getTime())) {
    return { ok: false, message: "A data da leitura é inválida." };
  }

  return {
    ok: true,
    data: { temperature, humidity, luminosity, level, smoke, measuredAt }
  };
}

// Grava a leitura e avalia as regras de alerta do silo.
export async function registerDeviceReading(
  siloId: number,
  data: ParsedReading
): Promise<SensorReading> {
  const reading = await SensorReading.create({ siloId, ...data });

  await evaluateReadingAgainstAlertRules({ siloId, ...data });

  return reading;
}
