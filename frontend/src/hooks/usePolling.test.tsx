import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePolling } from './usePolling';
import { RefreshContext } from '../contexts/RefreshContext';

let hidden = false;

beforeEach(() => {
  vi.useFakeTimers();
  hidden = false;
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('usePolling', () => {
  it('chama na hora e depois a cada intervalo', async () => {
    const callback = vi.fn();
    renderHook(() => usePolling(callback, 1000));

    expect(callback).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    expect(callback).toHaveBeenCalledTimes(2);
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    expect(callback).toHaveBeenCalledTimes(4);
  });

  it('não sobrepõe chamadas: espera a anterior terminar', async () => {
    let finish: () => void = () => {};
    const callback = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    renderHook(() => usePolling(callback, 1000));

    await act(async () => { await vi.advanceTimersByTimeAsync(10000); });
    expect(callback).toHaveBeenCalledTimes(1);

    await act(async () => { finish(); await vi.advanceTimersByTimeAsync(1000); });
    expect(callback).toHaveBeenCalledTimes(2);
  });

  it('para ao desmontar', async () => {
    const callback = vi.fn();
    const { unmount } = renderHook(() => usePolling(callback, 1000));
    unmount();

    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('pausa com a aba escondida e atualiza na hora ao voltar', async () => {
    const callback = vi.fn();
    renderHook(() => usePolling(callback, 1000));
    expect(callback).toHaveBeenCalledTimes(1);

    hidden = true;
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(callback).toHaveBeenCalledTimes(1);

    hidden = false;
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(callback).toHaveBeenCalledTimes(2);
  });

  it('um erro no callback não derruba o ciclo', async () => {
    const callback = vi.fn().mockRejectedValueOnce(new Error('falhou')).mockResolvedValue(undefined);
    renderHook(() => usePolling(callback, 1000));

    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    expect(callback.mock.calls.length).toBeGreaterThanOrEqual(3);
  });

  it('usa sempre a versão mais recente do callback', async () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = renderHook(({ cb }) => usePolling(cb, 1000), { initialProps: { cb: first } });

    rerender({ cb: second });
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });

    expect(second).toHaveBeenCalledTimes(1);
    expect(first).toHaveBeenCalledTimes(1);
  });
});

describe('usePolling com taxa escolhida pelo usuário', () => {
  it('usa a taxa do seletor no lugar do padrão da tela', async () => {
    const callback = vi.fn();
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <RefreshContext.Provider value={{ seconds: 2, setSeconds: () => {} }}>{children}</RefreshContext.Provider>
    );
    renderHook(() => usePolling(callback, 30000), { wrapper });

    expect(callback).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    expect(callback).toHaveBeenCalledTimes(2);
  });

  it('com "Padrão da tela" (null) mantém o intervalo da tela', async () => {
    const callback = vi.fn();
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <RefreshContext.Provider value={{ seconds: null, setSeconds: () => {} }}>{children}</RefreshContext.Provider>
    );
    renderHook(() => usePolling(callback, 5000), { wrapper });

    await act(async () => { await vi.advanceTimersByTimeAsync(4000); });
    expect(callback).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    expect(callback).toHaveBeenCalledTimes(2);
  });
});
