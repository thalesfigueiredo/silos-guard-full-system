import { describe, expect, it } from 'vitest';
import { buildTicks } from './chart';

const HOUR = 3600 * 1000;

function offsetMs(ms: number): number {
  return new Date(ms).getTimezoneOffset() * 60 * 1000;
}

describe('buildTicks', () => {
  const now = new Date('2026-10-06T15:37:21Z').getTime();

  it.each([
    [1, 10 * 60 * 1000],
    [6, HOUR],
    [24, 4 * HOUR],
    [168, 24 * HOUR]
  ])('período de %i h: poucas marcações, em passo redondo', (hours, expectedStep) => {
    const from = now - hours * HOUR;
    const ticks = buildTicks(from, now);

    expect(ticks.length).toBeGreaterThanOrEqual(3);
    expect(ticks.length).toBeLessThanOrEqual(8);
    expect(ticks[1] - ticks[0]).toBe(expectedStep);
  });

  it('todas as marcações estão dentro do período, em ordem e alinhadas ao horário local', () => {
    const from = now - 24 * HOUR;
    const ticks = buildTicks(from, now);
    const step = ticks[1] - ticks[0];

    ticks.forEach((tick, i) => {
      expect(tick).toBeGreaterThanOrEqual(from);
      expect(tick).toBeLessThanOrEqual(now);
      expect((tick - offsetMs(tick)) % step).toBe(0);
      if (i > 0) expect(tick).toBeGreaterThan(ticks[i - 1]);
    });
  });

  it('período de 24 h cai em horas cheias do horário local (minuto 0)', () => {
    const ticks = buildTicks(now - 24 * HOUR, now);
    ticks.forEach((tick) => expect(new Date(tick).getMinutes()).toBe(0));
  });

  it('períodos muito longos continuam com poucas marcações', () => {
    expect(buildTicks(now - 720 * HOUR, now).length).toBeLessThanOrEqual(8);
  });

  it('período vazio ou invertido não gera marcações', () => {
    expect(buildTicks(now, now)).toEqual([]);
    expect(buildTicks(now, now - HOUR)).toEqual([]);
  });
});
