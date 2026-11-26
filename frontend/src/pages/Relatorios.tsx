import { useEffect, useState } from 'react';
import api from '../services/api';
import type { SensorReading, Silo } from '../types';

function toCsv(readings: SensorReading[]): string {
  const header = 'measuredAt,temperature,humidity,level,luminosity,smoke';
  const rows = readings.map((r) =>
    [r.measuredAt, r.temperature, r.humidity, r.level, r.luminosity, r.smoke]
      .map((v) => (v ?? ''))
      .join(',')
  );
  return [header, ...rows].join('\n');
}

function downloadCsv(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export default function Relatorios() {
  const [silos, setSilos] = useState<Silo[]>([]);
  const [siloId, setSiloId] = useState<number | null>(null);
  const [readings, setReadings] = useState<SensorReading[]>([]);
  const [error, setError] = useState('');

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
    if (siloId === null) return;
    api
      .get<SensorReading[]>(`/sensor-readings/silo/${siloId}`)
      .then((r) => setReadings(r.data))
      .catch(() => setError('Não foi possível carregar o histórico deste silo.'));
  }, [siloId]);

  const silo = silos.find((s) => s.id === siloId);

  return (
    <section className="page">
      <div className="card">
        <h2>Relatórios</h2>
        <p>Consulte o histórico de leituras de um silo e exporte em CSV.</p>

        {error && <div className="panel error">{error}</div>}

        {silos.length > 0 && (
          <select value={siloId ?? ''} onChange={(e) => setSiloId(Number(e.target.value))}>
            {silos.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        )}

        <p>{readings.length} leitura(s) encontrada(s){silo ? ` para ${silo.name}` : ''}.</p>

        <button
          className="primary"
          disabled={readings.length === 0}
          onClick={() => downloadCsv(`leituras-silo-${siloId}.csv`, toCsv(readings))}
        >
          Baixar CSV
        </button>
      </div>
    </section>
  );
}
