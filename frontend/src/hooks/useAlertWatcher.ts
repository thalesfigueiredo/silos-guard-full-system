import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../services/api';
import { SEVERITY_LABEL, detectNewAlerts } from '../utils/format';
import { usePolling } from './usePolling';
import type { Alert, AlertSeverity } from '../types';

export interface ToastItem {
  id: number;
  severity: AlertSeverity;
  title: string;
  message: string;
}

function toToast(alert: Alert): ToastItem {
  return {
    id: alert.id,
    severity: alert.severity,
    title: `${alert.silo?.name ?? `Silo #${alert.siloId}`} · ${SEVERITY_LABEL[alert.severity]}`,
    message: alert.message
  };
}

// Consulta os alertas ativos a cada 5 s e avisa na tela quando surge um novo.
// `resetKey` (ex.: empresa atual) zera o histórico ao trocar de contexto.
export function useAlertWatcher(resetKey: unknown, enabled = true) {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const known = useRef<Set<number> | null>(null);

  useEffect(() => {
    known.current = null;
    setAlerts([]);
    setToasts([]);
  }, [resetKey]);

  usePolling(async () => {
    if (!enabled) return;
    try {
      const { data } = await api.get<Alert[]>('/alerts/active');
      const { fresh, next } = detectNewAlerts(known.current, data);

      known.current = next;
      setAlerts(data);

      if (fresh.length > 0) {
        setToasts((current) => [...fresh.map(toToast), ...current].slice(0, 4));
      }
    } catch {
      // sem conexão com a API: tenta de novo no próximo ciclo
    }
  }, 5000);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  return { alerts, toasts, dismiss };
}
