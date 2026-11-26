import { describe, expect, it } from 'vitest';
import {
  detectNewAlerts,
  formatDuration,
  formatValue,
  overallState,
  siloState,
  timeAgo
} from './format';

describe('formatDuration', () => {
  it('formata segundos, minutos e horas', () => {
    expect(formatDuration(45)).toBe('45 s');
    expect(formatDuration(120)).toBe('2 min');
    expect(formatDuration(3600)).toBe('1 h');
    expect(formatDuration(5400)).toBe('1 h 30 min');
    expect(formatDuration(10800)).toBe('3 h');
  });
});

describe('timeAgo', () => {
  const now = new Date('2026-10-06T12:00:00Z').getTime();

  it('descreve há quanto tempo foi', () => {
    expect(timeAgo('2026-10-06T11:59:58Z', now)).toBe('agora');
    expect(timeAgo('2026-10-06T11:59:30Z', now)).toBe('há 30 s');
    expect(timeAgo('2026-10-06T11:55:00Z', now)).toBe('há 5 min');
    expect(timeAgo('2026-10-06T09:00:00Z', now)).toBe('há 3 h');
    expect(timeAgo('2026-10-04T12:00:00Z', now)).toBe('há 2 d');
  });

  it('trata ausência de data', () => {
    expect(timeAgo(null, now)).toBe('nunca');
    expect(timeAgo(undefined, now)).toBe('nunca');
  });
});

describe('formatValue', () => {
  it('usa vírgula decimal e unidade, e traço quando não há valor', () => {
    expect(formatValue(27.43, '°C')).toBe('27,4 °C');
    expect(formatValue(1820.4, '', 0)).toBe('1.820');
    expect(formatValue(null, '%')).toBe('—');
    expect(formatValue(undefined)).toBe('—');
  });
});

describe('estado do silo', () => {
  const alerts = [
    { siloId: 1, severity: 'critical' as const },
    { siloId: 2, severity: 'warning' as const },
    { siloId: 3, severity: 'info' as const }
  ];

  it('crítico vence tudo', () => {
    expect(siloState(1, alerts, true)).toBe('critical');
    expect(siloState(1, alerts, false)).toBe('critical');
  });

  it('atenção quando só há alerta de atenção', () => {
    expect(siloState(2, alerts, true)).toBe('warning');
  });

  it('alerta informativo não muda o estado', () => {
    expect(siloState(3, alerts, true)).toBe('safe');
  });

  it('só diz seguro com a placa online; sem placa, "sem dados"', () => {
    expect(siloState(9, alerts, true)).toBe('safe');
    expect(siloState(9, alerts, false)).toBe('nodata');
  });

  it('estado geral é o pior entre os silos', () => {
    expect(overallState(['safe', 'warning', 'safe'])).toBe('warning');
    expect(overallState(['safe', 'critical', 'nodata'])).toBe('critical');
    expect(overallState(['safe', 'nodata'])).toBe('nodata');
    expect(overallState(['safe', 'safe'])).toBe('safe');
    expect(overallState([])).toBe('nodata');
  });
});

describe('detectNewAlerts', () => {
  it('na primeira consulta nada é novo (só guarda o que existe)', () => {
    const { fresh, next } = detectNewAlerts(null, [{ id: 1 }, { id: 2 }]);
    expect(fresh).toEqual([]);
    expect([...next].sort()).toEqual([1, 2]);
  });

  it('depois, só o que não estava antes é novo', () => {
    const { fresh, next } = detectNewAlerts(new Set([1, 2]), [{ id: 2 }, { id: 3 }]);
    expect(fresh).toEqual([{ id: 3 }]);
    expect([...next].sort()).toEqual([2, 3]);
  });

  it('alerta que sumiu e voltou (novo id) avisa de novo', () => {
    const first = detectNewAlerts(new Set([1]), []);
    expect(first.fresh).toEqual([]);
    const again = detectNewAlerts(first.next, [{ id: 7 }]);
    expect(again.fresh).toEqual([{ id: 7 }]);
  });
});
