import { useState } from 'react';
import api from '../services/api';
import SiloGauge from '../components/SiloGauge';
import StatCard from '../components/StatCard';
import { usePolling } from '../hooks/usePolling';
import { STATE_LABEL, formatDuration, formatValue, overallState, siloState, timeAgo } from '../utils/format';
import type { SiloState } from '../utils/format';
import type { DashboardSummary, OutOfRange, SensorReading } from '../types';

const STATE_TAG: Record<SiloState, string> = { safe: 'ok', warning: 'warn', critical: 'danger', nodata: 'muted' };

export default function Dashboard() {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [latest, setLatest] = useState<Record<number, SensorReading | null>>({});
  const [kpi, setKpi] = useState<Record<number, OutOfRange>>({});
  const [error, setError] = useState('');

  usePolling(async () => {
    try {
      const { data: summary } = await api.get<DashboardSummary>('/dashboard/summary');

      const [latestList, outOfRange] = await Promise.all([
        Promise.all(
          summary.silos.map((silo) =>
            api
              .get<SensorReading>(`/sensor-readings/silo/${silo.id}/latest`)
              .then((r) => r.data)
              .catch(() => null)
          )
        ),
        api
          .get<OutOfRange[]>('/alerts/out-of-range?hours=24')
          .then((r) => r.data)
          .catch(() => [] as OutOfRange[])
      ]);

      setData(summary);
      setLatest(Object.fromEntries(summary.silos.map((silo, index) => [silo.id, latestList[index]])));
      setKpi(Object.fromEntries(outOfRange.map((item) => [item.siloId, item])));
      setError('');
    } catch {
      setError('Não foi possível carregar o resumo do dashboard.');
    }
  }, 3000);

  const silos = data?.silos ?? [];
  const alerts = data?.activeAlerts ?? [];
  const devices = data?.devices ?? [];
  const totals = data?.totals;

  const siloStates = silos.map((silo) => ({
    silo,
    state: siloState(silo.id, alerts, devices.some((device) => device.siloId === silo.id && device.online === true))
  }));
  const overall = overallState(siloStates.map((item) => item.state));

  const critical = alerts.filter((alert) => alert.severity === 'critical').length;
  const warning = alerts.filter((alert) => alert.severity === 'warning').length;
  const offline = devices.filter((device) => !device.online).length;

  const summaryParts: string[] = [];
  if (silos.length === 0) summaryParts.push('Nenhum silo cadastrado ainda');
  if (critical > 0) summaryParts.push(`${critical} alerta${critical > 1 ? 's' : ''} crítico${critical > 1 ? 's' : ''}`);
  if (warning > 0) summaryParts.push(`${warning} alerta${warning > 1 ? 's' : ''} de atenção`);
  if (offline > 0) summaryParts.push(`${offline} dispositivo${offline > 1 ? 's' : ''} offline`);
  if (summaryParts.length === 0 && silos.length > 0) summaryParts.push('Todos os silos dentro dos limites');

  const siloName = (id: number) => silos.find((silo) => silo.id === id)?.name ?? `#${id}`;

  return (
    <div>
      <div className="page-heading">
        <h2>Visão geral</h2>
        <span className="live-note">● atualiza sozinho a cada 5 s</span>
      </div>

      {error && <div className="panel error">{error}</div>}

      <div className={`status-banner ${overall}`}>
        <div>
          <strong>{STATE_LABEL[overall]}</strong>
          <p>{summaryParts.join(' · ')}</p>
        </div>
      </div>

      <div className="stats">
        <StatCard label="Silos" value={totals?.silos ?? 0} />
        <StatCard
          label="Dispositivos"
          value={totals?.devices ?? 0}
          detail={totals ? `${totals.onlineDevices} online / ${totals.offlineDevices} offline` : undefined}
          tone="green"
        />
        <StatCard label="Alertas ativos" value={totals?.activeAlerts ?? 0} tone="orange" />
        <StatCard label="Leituras recentes" value={data?.recentReadings?.length ?? 0} tone="purple" />
      </div>

      <div className="silo-grid">
        {siloStates.map(({ silo, state }) => {
          const reading = latest[silo.id];
          const k = kpi[silo.id];

          return (
            <div className={`card silo-status ${state}`} key={silo.id}>
              <div className="silo-status-head">
                <h3>{silo.name}</h3>
                <span className={`tag ${STATE_TAG[state]}`}>{STATE_LABEL[state]}</span>
              </div>

              {reading ? (
                <>
                  <div className="silo-body">
                  <SiloGauge level={reading.level} />
                  <dl className="silo-details">
                    <div>
                      <dt>Temperatura</dt>
                      <dd>{formatValue(reading.temperature, '°C')}</dd>
                    </div>
                    <div>
                      <dt>Umidade</dt>
                      <dd>{formatValue(reading.humidity, '%')}</dd>
                    </div>
                    <div>
                      <dt>Nível</dt>
                      <dd>{formatValue(reading.level, '%')}</dd>
                    </div>
                    <div>
                      <dt>Luminosidade</dt>
                      <dd>{formatValue(reading.luminosity, '', 0)}</dd>
                    </div>
                    <div>
                      <dt>Fumaça (MQ-2)</dt>
                      <dd>{formatValue(reading.smoke, '', 0)}</dd>
                    </div>
                  </dl>
                  </div>
                  <p className="note-line">Última leitura {timeAgo(reading.measuredAt)}</p>
                </>
              ) : (
                <p className="silo-no-data">Sem leitura ainda.</p>
              )}

              {k && (
                <p className="note-line">
                  {k.outOfRangeSeconds === 0
                    ? 'Sem tempo fora da faixa nas últimas 24 h.'
                    : `Fora da faixa (24 h): ${formatDuration(k.outOfRangeSeconds)} (${k.percentOutOfRange.toLocaleString('pt-BR')}%) em ${k.episodes} ocorrência${k.episodes > 1 ? 's' : ''}${k.activeNow ? ', ainda em curso' : ''}.`}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {data && data.recentReadings.length > 0 && (
        <div className="card">
          <h2>Últimas leituras</h2>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Silo</th>
                  <th>Temp. (°C)</th>
                  <th>Umidade (%)</th>
                  <th>Nível (%)</th>
                  <th>Quando</th>
                </tr>
              </thead>
              <tbody>
                {data.recentReadings.slice(0, 8).map((reading) => (
                  <tr key={reading.id}>
                    <td>{siloName(reading.siloId)}</td>
                    <td>{formatValue(reading.temperature)}</td>
                    <td>{formatValue(reading.humidity)}</td>
                    <td>{formatValue(reading.level)}</td>
                    <td>{new Date(reading.measuredAt).toLocaleString('pt-BR')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
