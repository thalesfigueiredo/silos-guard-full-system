import type { Alert, AlertCondition, AlertMetric, AlertSeverity } from '../types';

export const METRIC_LABEL: Record<AlertMetric, string> = {
  temperature: 'Temperatura',
  humidity: 'Umidade',
  luminosity: 'Luminosidade',
  level: 'Nível',
  smoke: 'Fumaça'
};

export const METRIC_UNIT: Record<AlertMetric, string> = {
  temperature: '°C',
  humidity: '%',
  luminosity: '',
  level: '%',
  smoke: ''
};

export const CONDITION_SYMBOL: Record<AlertCondition, string> = {
  greater_than: '>',
  less_than: '<',
  greater_than_or_equal: '≥',
  less_than_or_equal: '≤'
};

export const SEVERITY_LABEL: Record<AlertSeverity, string> = {
  info: 'Informativo',
  warning: 'Atenção',
  critical: 'Crítico'
};

export function formatDuration(totalSeconds: number): string {
  if (totalSeconds < 60) return `${Math.round(totalSeconds)} s`;

  const minutes = Math.round(totalSeconds / 60);
  if (minutes < 60) return `${minutes} min`;

  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

export function timeAgo(iso: string | null | undefined, now: number = Date.now()): string {
  if (!iso) return 'nunca';

  const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (seconds < 10) return 'agora';
  if (seconds < 60) return `há ${seconds} s`;

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `há ${minutes} min`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `há ${hours} h`;

  return `há ${Math.floor(hours / 24)} d`;
}

export function formatValue(value: number | null | undefined, unit = '', decimals = 1): string {
  if (value === null || value === undefined) return '—';
  const text = Number(value).toLocaleString('pt-BR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals
  });
  return unit ? `${text} ${unit}` : text;
}

// ---------- estado do silo (Seguro / Atenção / Crítico / Sem dados) ----------

export type SiloState = 'critical' | 'warning' | 'nodata' | 'safe';

export const STATE_LABEL: Record<SiloState, string> = {
  critical: 'CRÍTICO',
  warning: 'ATENÇÃO',
  nodata: 'SEM DADOS',
  safe: 'SEGURO'
};

// Só se diz "seguro" quando há uma placa online: sem dados, não dá para afirmar.
export function siloState(
  siloId: number,
  activeAlerts: Pick<Alert, 'siloId' | 'severity'>[],
  deviceOnline: boolean
): SiloState {
  const mine = activeAlerts.filter((alert) => alert.siloId === siloId);

  if (mine.some((alert) => alert.severity === 'critical')) return 'critical';
  if (mine.some((alert) => alert.severity === 'warning')) return 'warning';
  if (!deviceOnline) return 'nodata';
  return 'safe';
}

const STATE_ORDER: SiloState[] = ['critical', 'warning', 'nodata', 'safe'];

export function overallState(states: SiloState[]): SiloState {
  for (const state of STATE_ORDER) {
    if (states.includes(state)) return state;
  }
  return 'nodata';
}

// ---------- alertas novos (para os avisos na tela) ----------

// `known` é null enquanto não houve a primeira consulta: nela nada é "novo",
// só se guarda o que já existe (para não avisar de tudo ao abrir o painel).
export function detectNewAlerts<T extends { id: number }>(
  known: Set<number> | null,
  current: T[]
): { fresh: T[]; next: Set<number> } {
  const next = new Set(current.map((alert) => alert.id));

  if (known === null) {
    return { fresh: [], next };
  }

  return { fresh: current.filter((alert) => !known.has(alert.id)), next };
}
