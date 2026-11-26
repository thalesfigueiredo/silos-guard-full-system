import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

const KEY = 'silos_guard_refresh_seconds';

// Opções de taxa de atualização do painel (segundos). "Padrão" = cada tela usa o seu ritmo.
export const REFRESH_OPTIONS = [2, 3, 5, 10, 30, 60] as const;

interface RefreshValue {
  // null = padrão de cada tela
  seconds: number | null;
  setSeconds(value: number | null): void;
}

export const RefreshContext = createContext<RefreshValue | undefined>(undefined);

function readStored(): number | null {
  try {
    const value = Number(localStorage.getItem(KEY));
    return (REFRESH_OPTIONS as readonly number[]).includes(value) ? value : null;
  } catch {
    return null;
  }
}

export function RefreshProvider({ children }: { children: ReactNode }) {
  const [seconds, setState] = useState<number | null>(readStored);

  const value = useMemo<RefreshValue>(
    () => ({
      seconds,
      setSeconds(next) {
        setState(next);
        try {
          if (next === null) localStorage.removeItem(KEY);
          else localStorage.setItem(KEY, String(next));
        } catch {
          // sem armazenamento: vale só até recarregar
        }
      }
    }),
    [seconds]
  );

  return <RefreshContext.Provider value={value}>{children}</RefreshContext.Provider>;
}

export function useRefreshRate(): RefreshValue | undefined {
  return useContext(RefreshContext);
}
