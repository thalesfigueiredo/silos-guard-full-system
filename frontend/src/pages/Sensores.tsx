import { useEffect, useRef, useState } from 'react';
import api from '../services/api';
import SensorChart from '../components/SensorChart';
import type { ChartPoint } from '../components/SensorChart';
import StatCard from '../components/StatCard';
import { usePolling } from '../hooks/usePolling';
import { formatValue, timeAgo } from '../utils/format';
import type { HistoryPoint, ReadingHistory, SensorReading, Silo } from '../types';

const PERIODS = [
  { hours: 1, label: '1 h' },
  { hours: 6, label: '6 h' },
  { hours: 24, label: '24 h' }
];

type Field = 'temperature' | 'humidity' | 'luminosity' | 'level' | 'smoke';

function toSeries(points: HistoryPoint[], field: Field): ChartPoint[] {
  return points.map((point) => ({ ts: new Date(point.t).getTime(), value: point[field] }));
}

export default function Sensores() {
  const [silos, setSilos] = useState<Silo[]>([]);
  const [siloId, setSiloId] = useState<number | null>(null);
  const [hours, setHours] = useState(24);
  const [history, setHistory] = useState<ReadingHistory | null>(null);
  const [latest, setLatest] = useState<SensorReading | null>(null);
  const [recent, setRecent] = useState<SensorReading[]>([]);
  const [error, setError] = useState('');

  // Evita que a resposta de um silo/período antigo apareça depois de trocar de seleção.
  const currentKey = useRef('');

  useEffect(() => {
    api
      .get<Silo[]>('/silos')
      .then((r) => {
        setSilos(r.data);
        if (r.data.length > 0) setSiloId(r.data[0].id);
      })
      .catch(() => setError('Não foi possível carregar os silos.'));
  }, []);

  useEffect(() => {
    currentKey.current = `${siloId}|${hours}`;
    setHistory(null);
    setLatest(null);
    setRecent([]);
  }, [siloId, hours]);

  usePolling(
    async () => {
      if (siloId === null) return;
      const key = `${siloId}|${hours}`;

      try {
        const [historyRes, latestRes, recentRes] = await Promise.all([
          api.get<ReadingHistory>(`/sensor-readings/silo/${siloId}/history?hours=${hours}`),
          api.get<SensorReading>(`/sensor-readings/silo/${siloId}/latest`).catch(() => null),
          api.get<SensorReading[]>(`/sensor-readings/silo/${siloId}/recent?limit=10`)
        ]);

        if (currentKey.current !== key) return;

        setHistory(historyRes.data);
        setLatest(latestRes ? latestRes.data : null);
        setRecent(recentRes.data);
        setError('');
      } catch {
        if (currentKey.current === key) setError('Não foi possível carregar as leituras deste silo.');
      }
    },
    3000,
    [siloId, hours]
  );

  const points = history?.points ?? [];
  const fromMs = history ? new Date(history.from).getTime() : Date.now() - hours * 3600 * 1000;
  const toMs = history ? new Date(history.to).getTime() : Date.now();
  const common = { fromMs, toMs };

  return (
    <section className="page">
      <div className="page-heading">
        <h2>Sensores</h2>
        <div className="toolbar">
          {silos.length > 0 && (
            <select value={siloId ?? ''} onChange={(e) => setSiloId(Number(e.target.value))}>
              {silos.map((silo) => (
                <option key={silo.id} value={silo.id}>
                  {silo.name}
                </option>
              ))}
            </select>
          )}
          <div className="segmented" role="group" aria-label="Período">
            {PERIODS.map((period) => (
              <button
                key={period.hours}
                type="button"
                className={period.hours === hours ? 'active' : ''}
                onClick={() => setHours(period.hours)}
              >
                {period.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && <div className="panel error">{error}</div>}

      <p className="live-note">
        {latest ? `Última leitura ${timeAgo(latest.measuredAt)}` : 'Sem leituras ainda'} · atualiza sozinho a cada 10 s
      </p>

      <div className="stats">
        <StatCard label="Temperatura" value={formatValue(latest?.temperature, '°C')} detail="DHT11" />
        <StatCard label="Umidade do ar" value={formatValue(latest?.humidity, '%')} detail="DHT11" />
        <StatCard label="Nível do silo" value={formatValue(latest?.level, '%')} detail="Potenciômetro" />
        <StatCard label="Luminosidade" value={formatValue(latest?.luminosity, '', 0)} detail="LDR (0 a 4095)" />
        <StatCard label="Fumaça" value={formatValue(latest?.smoke, '', 0)} detail="MQ-2 (leitura bruta)" />
      </div>

      <div className="chart-grid">
        <SensorChart title="Temperatura" unit="°C" color="#e07b1a" data={toSeries(points, 'temperature')} latest={formatValue(latest?.temperature, '°C')} loading={history === null} {...common} />
        <SensorChart title="Umidade do ar" unit="%" color="#2f7de1" data={toSeries(points, 'humidity')} latest={formatValue(latest?.humidity, '%')} loading={history === null} {...common} />
        <SensorChart title="Nível do silo" unit="%" color="#1f9d6b" data={toSeries(points, 'level')} latest={formatValue(latest?.level, '%')} loading={history === null} {...common} />
        <SensorChart title="Luminosidade" unit="" decimals={0} color="#b89600" data={toSeries(points, 'luminosity')} latest={formatValue(latest?.luminosity, '', 0)} loading={history === null} {...common} />
        <SensorChart title="Fumaça (MQ-2)" unit="" decimals={0} color="#7a7a7a" data={toSeries(points, 'smoke')} latest={formatValue(latest?.smoke, '', 0)} loading={history === null} {...common} />
      </div>

      <div className="card">
        <h2>Leituras mais recentes</h2>
        {recent.length === 0 ? (
          <p>Nenhuma leitura registrada para este silo ainda.</p>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Quando</th>
                  <th>Temp. (°C)</th>
                  <th>Umidade (%)</th>
                  <th>Nível (%)</th>
                  <th>Luz</th>
                  <th>Fumaça</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((reading) => (
                  <tr key={reading.id}>
                    <td>{new Date(reading.measuredAt).toLocaleString('pt-BR')}</td>
                    <td>{formatValue(reading.temperature)}</td>
                    <td>{formatValue(reading.humidity)}</td>
                    <td>{formatValue(reading.level)}</td>
                    <td>{formatValue(reading.luminosity, '', 0)}</td>
                    <td>{formatValue(reading.smoke, '', 0)}</td>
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
