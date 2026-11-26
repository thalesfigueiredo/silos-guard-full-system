const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// Passos "redondos" para as marcações do eixo de tempo.
const TICK_STEPS_MS = [
  5 * MINUTE, 10 * MINUTE, 15 * MINUTE, 30 * MINUTE,
  HOUR, 2 * HOUR, 3 * HOUR, 4 * HOUR, 6 * HOUR, 12 * HOUR,
  DAY, 2 * DAY, 7 * DAY
];

// Marcações do eixo de tempo em horários redondos do fuso LOCAL (ex.: 08:00, 12:00),
// no máximo `maxTicks`. Calculadas aqui para não depender da escolha automática do
// gráfico, que gera marcações demais num eixo de tempo.
export function buildTicks(fromMs: number, toMs: number, maxTicks = 7): number[] {
  const span = toMs - fromMs;
  if (!(span > 0)) return [];

  const step = TICK_STEPS_MS.find((candidate) => span / candidate <= maxTicks) ?? TICK_STEPS_MS[TICK_STEPS_MS.length - 1];

  // getTimezoneOffset: minutos entre o UTC e o horário local (positivo a oeste do UTC).
  const offset = new Date(fromMs).getTimezoneOffset() * MINUTE;
  const first = Math.ceil((fromMs - offset) / step) * step + offset;

  const ticks: number[] = [];
  for (let tick = first; tick <= toMs; tick += step) {
    ticks.push(tick);
  }
  return ticks;
}
