import { useState } from 'react';
import api from '../services/api';
import { usePolling } from '../hooks/usePolling';
import { METRIC_LABEL, SEVERITY_LABEL, formatDuration, timeAgo } from '../utils/format';
import type { Alert } from '../types';

const SEVERITY_TAG = { critical: 'danger', warning: 'warn', info: 'ok' } as const;

export default function Alertas() {
  const [active, setActive] = useState<Alert[]>([]);
  const [history, setHistory] = useState<Alert[]>([]);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  async function load() {
    try {
      const [activeRes, allRes] = await Promise.all([api.get<Alert[]>('/alerts/active'), api.get<Alert[]>('/alerts')]);
      setActive(activeRes.data);
      setHistory(allRes.data.filter((alert) => alert.status === 'resolved').slice(0, 15));
      setError('');
    } catch {
      setError('Não foi possível carregar os alertas.');
    }
  }

  usePolling(load, 3000);

  async function act(id: number, action: 'acknowledge' | 'resolve') {
    setBusyId(id);
    try {
      await api.patch(`/alerts/${id}/${action}`);
      await load();
    } catch {
      setError('Não foi possível atualizar o alerta.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="page">
      <div className="page-heading">
        <h2>Alertas</h2>
        <span className="live-note">● atualiza sozinho a cada 5 s</span>
      </div>

      {error && <div className="panel error">{error}</div>}

      <div className="card">
        <h2>Ativos</h2>
        {active.length === 0 && !error && <p>Nenhum alerta ativo no momento.</p>}
        {active.map((alert) => (
          <div className="alert" key={alert.id}>
            <div>
              <b>{alert.message}</b>
              <p>
                {alert.silo?.name ?? `Silo #${alert.siloId}`} · {alert.alertRule?.name ?? METRIC_LABEL[alert.metric]} · ativo {timeAgo(alert.triggeredAt)}
                {alert.status === 'acknowledged' ? ' · reconhecido' : ''}
              </p>
            </div>
            <div className="actions">
              <span className={`tag ${SEVERITY_TAG[alert.severity]}`}>{SEVERITY_LABEL[alert.severity]}</span>
              {alert.status === 'active' && (
                <button disabled={busyId === alert.id} onClick={() => act(alert.id, 'acknowledge')}>
                  Reconhecer
                </button>
              )}
              <button disabled={busyId === alert.id} onClick={() => act(alert.id, 'resolve')}>
                Resolver
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="card">
        <h2>Resolvidos recentemente</h2>
        {history.length === 0 ? (
          <p>Nenhum alerta resolvido ainda.</p>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Silo</th>
                  <th>Regra</th>
                  <th>Gravidade</th>
                  <th>Início</th>
                  <th>Duração</th>
                </tr>
              </thead>
              <tbody>
                {history.map((alert) => (
                  <tr key={alert.id}>
                    <td>{alert.silo?.name ?? `#${alert.siloId}`}</td>
                    <td>{alert.alertRule?.name ?? METRIC_LABEL[alert.metric]}</td>
                    <td>
                      <span className={`tag ${SEVERITY_TAG[alert.severity]}`}>{SEVERITY_LABEL[alert.severity]}</span>
                    </td>
                    <td>{new Date(alert.triggeredAt).toLocaleString('pt-BR')}</td>
                    <td>
                      {alert.resolvedAt
                        ? formatDuration((new Date(alert.resolvedAt).getTime() - new Date(alert.triggeredAt).getTime()) / 1000)
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
