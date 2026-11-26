import { useEffect, useRef } from 'react';
import { useRefreshRate } from '../contexts/RefreshContext';

// Executa `callback` já na montagem e depois a cada `intervalMs`.
// - Não sobrepõe chamadas (se a anterior ainda não terminou, espera).
// - Pausa com a aba escondida e atualiza na hora ao voltar a ela.
// - Usa sempre a versão mais recente do callback, sem reiniciar o ciclo.
export function usePolling(
  callback: () => void | Promise<void>,
  defaultIntervalMs: number,
  deps: unknown[] = []
): void {
  // Se o usuário escolheu uma taxa no painel, ela vale no lugar do padrão da tela.
  const override = useRefreshRate()?.seconds;
  const intervalMs = override ? override * 1000 : defaultIntervalMs;
  const saved = useRef(callback);
  saved.current = callback;

  useEffect(() => {
    let cancelled = false;
    let running = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const tick = async () => {
      if (cancelled) return;

      if (!document.hidden && !running) {
        running = true;
        try {
          await saved.current();
        } catch {
          // quem chama trata o erro; aqui só garantimos que o ciclo continua
        } finally {
          running = false;
        }
      }

      if (!cancelled) {
        timer = setTimeout(tick, intervalMs);
      }
    };

    const onVisibility = () => {
      if (!document.hidden) {
        clearTimeout(timer);
        void tick();
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    void tick();

    return () => {
      cancelled = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intervalMs, ...deps]);
}
