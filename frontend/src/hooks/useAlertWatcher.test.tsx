import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/api', () => ({ default: { get: vi.fn() } }));

import api from '../services/api';
import { useAlertWatcher } from './useAlertWatcher';

const get = api.get as unknown as ReturnType<typeof vi.fn>;

function alert(id: number, severity: 'critical' | 'warning', siloName: string) {
  return {
    id,
    siloId: id,
    severity,
    status: 'active',
    message: `Alerta ${id}`,
    silo: { id, name: siloName }
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  get.mockReset();
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useAlertWatcher', () => {
  it('não avisa do que já existia ao abrir; avisa só do que surge depois', async () => {
    get.mockResolvedValueOnce({ data: [alert(1, 'warning', 'Silo 1')] });
    get.mockResolvedValueOnce({ data: [alert(1, 'warning', 'Silo 1'), alert(2, 'critical', 'Silo 2')] });
    get.mockResolvedValue({ data: [alert(1, 'warning', 'Silo 1'), alert(2, 'critical', 'Silo 2')] });

    const { result } = renderHook(() => useAlertWatcher('empresa-1'));
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });

    expect(result.current.alerts).toHaveLength(1);
    expect(result.current.toasts).toHaveLength(0);

    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });

    expect(result.current.alerts).toHaveLength(2);
    expect(result.current.toasts).toHaveLength(1);
    expect(result.current.toasts[0].title).toBe('Silo 2 · Crítico');
    expect(result.current.toasts[0].severity).toBe('critical');

    // o mesmo alerta, nas próximas consultas, não gera novo aviso
    await act(async () => { await vi.advanceTimersByTimeAsync(10000); });
    expect(result.current.toasts).toHaveLength(1);
  });

  it('dispensar um aviso o remove', async () => {
    get.mockResolvedValueOnce({ data: [] });
    get.mockResolvedValue({ data: [alert(5, 'critical', 'Silo 5')] });

    const { result } = renderHook(() => useAlertWatcher('empresa-1'));
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(result.current.toasts).toHaveLength(1);

    act(() => result.current.dismiss(5));
    expect(result.current.toasts).toHaveLength(0);
  });

  it('trocar de empresa zera tudo e não dispara avisos do que já existe na nova', async () => {
    get.mockResolvedValueOnce({ data: [] });
    get.mockResolvedValueOnce({ data: [alert(1, 'critical', 'Silo 1')] });
    get.mockResolvedValue({ data: [alert(9, 'critical', 'Silo da outra empresa')] });

    const { result, rerender } = renderHook(({ key }) => useAlertWatcher(key), { initialProps: { key: 'a' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(result.current.toasts).toHaveLength(1);

    rerender({ key: 'b' });
    expect(result.current.alerts).toHaveLength(0);
    expect(result.current.toasts).toHaveLength(0);

    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(result.current.alerts).toHaveLength(1);
    expect(result.current.toasts).toHaveLength(0);
  });

  it('falha de rede não quebra nem apaga o que já se sabia', async () => {
    get.mockResolvedValueOnce({ data: [alert(1, 'warning', 'Silo 1')] });
    get.mockRejectedValue(new Error('sem rede'));

    const { result } = renderHook(() => useAlertWatcher('empresa-1'));
    await act(async () => { await vi.advanceTimersByTimeAsync(11000); });

    expect(result.current.alerts).toHaveLength(1);
    expect(result.current.toasts).toHaveLength(0);
  });
});
