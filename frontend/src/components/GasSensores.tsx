import { useEffect, useState } from 'react';
import api from '../services/api';
import type { AlertMetric, AlertRule, Silo } from '../types';

type GasMetric = Extract<AlertMetric, 'smoke'>;

interface SensorInfo {
  metric: GasMetric;
  flag: 'smokeEnabled';
  title: string;
  short: string;
}

const SENSORS: SensorInfo[] = [
  { metric: 'smoke', flag: 'smokeEnabled', title: 'MQ-2 · fumaça e gases combustíveis', short: 'Fumaça' }
];

interface Limits {
  yellow: string;
  yellowBuzzer: boolean;
  red: string;
  redBuzzer: boolean;
}

interface Props {
  silos: Silo[];
  rules: AlertRule[];
  onChanged: () => Promise<void> | void;
  onError: (message: string) => void;
}

const find = (rules: AlertRule[], siloId: number, metric: GasMetric, severity: 'warning' | 'critical') =>
  rules.find((r) => r.siloId === siloId && r.metric === metric && r.severity === severity);

function limitsFrom(rules: AlertRule[], siloId: number, metric: GasMetric): Limits {
  const yellow = find(rules, siloId, metric, 'warning');
  const red = find(rules, siloId, metric, 'critical');
  return {
    yellow: yellow ? String(Number(yellow.threshold)) : '',
    yellowBuzzer: yellow?.buzzer ?? false,
    red: red ? String(Number(red.threshold)) : '',
    redBuzzer: red?.buzzer ?? true
  };
}

export default function GasSensores({ silos, rules, onChanged, onError }: Props) {
  const [siloId, setSiloId] = useState<number | ''>(silos[0]?.id ?? '');
  const [limits, setLimits] = useState<Record<GasMetric, Limits>>({
    smoke: { yellow: '', yellowBuzzer: false, red: '', redBuzzer: true }
  });
  const [busy, setBusy] = useState<string>('');
  const [saved, setSaved] = useState<string>('');

  useEffect(() => {
    if (siloId === '' && silos.length > 0) setSiloId(silos[0].id);
  }, [silos, siloId]);

  useEffect(() => {
    if (siloId === '') return;
    setLimits({ smoke: limitsFrom(rules, siloId, 'smoke') });
  }, [siloId, rules]);

  const silo = silos.find((s) => s.id === siloId);

  if (!silo) {
    return null;
  }

  async function setEnabled(sensor: SensorInfo, enabled: boolean) {
    setBusy(sensor.metric);
    setSaved('');
    try {
      await api.put(`/silos/${silo!.id}`, { [sensor.flag]: enabled });
      await onChanged();
    } catch (err: any) {
      onError(err?.response?.data?.message || 'Não foi possível alterar o sensor.');
    } finally {
      setBusy('');
    }
  }

  async function upsert(sensor: SensorInfo, severity: 'warning' | 'critical', value: string, buzzer: boolean) {
    const existing = find(rules, silo!.id, sensor.metric, severity);
    const label = severity === 'warning' ? 'amarelo' : 'vermelho';

    if (value.trim() === '') {
      // Sem limite: a regra existente é desativada (continua cadastrada).
      if (existing && existing.isActive) {
        await api.put(`/alert-rules/${existing.id}`, { isActive: false });
      }
      return;
    }

    const body = {
      name: `${sensor.short} · ${label}`,
      metric: sensor.metric,
      condition: 'greater_than_or_equal',
      threshold: Number(value),
      severity,
      isActive: true,
      buzzer
    };

    if (existing) {
      await api.put(`/alert-rules/${existing.id}`, { ...body, name: existing.name });
    } else {
      await api.post('/alert-rules', { ...body, siloId: silo!.id });
    }
  }

  async function saveLimits(sensor: SensorInfo) {
    const l = limits[sensor.metric];
    const y = l.yellow.trim() === '' ? null : Number(l.yellow);
    const r = l.red.trim() === '' ? null : Number(l.red);

    if ((y !== null && Number.isNaN(y)) || (r !== null && Number.isNaN(r))) {
      onError('Informe os limites como números.');
      return;
    }
    if (y !== null && r !== null && y >= r) {
      onError('O limite do amarelo (alerta) deve ser menor que o do vermelho (alarme).');
      return;
    }

    setBusy(sensor.metric);
    setSaved('');
    try {
      await upsert(sensor, 'warning', l.yellow, l.yellowBuzzer);
      await upsert(sensor, 'critical', l.red, l.redBuzzer);
      await onChanged();
      setSaved(sensor.metric);
    } catch (err: any) {
      onError(err?.response?.data?.message || 'Não foi possível salvar os limites.');
    } finally {
      setBusy('');
    }
  }

  const patch = (metric: GasMetric, change: Partial<Limits>) =>
    setLimits((prev) => ({ ...prev, [metric]: { ...prev[metric], ...change } }));

  return (
    <div className="card gas-card">
      <div className="page-heading">
        <h3>Sensor de fumaça (MQ-2)</h3>
        <label className="inline-field">
          Silo
          <select value={siloId} onChange={(e) => setSiloId(Number(e.target.value))}>
            {silos.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="note-line">
        Habilite o sensor se ele estiver ligado na placa deste silo e defina os limites abaixo. A placa recebe tudo na hora, por MQTT.
      </p>
      <ul className="gas-tips">
        <li>As leituras são brutas (0 a 4095), sem calibração em ppm.</li>
        <li>Veja o valor do ar limpo antes de escolher os limites.</li>
        <li>O sensor precisa de 2 minutos de aquecimento depois de ligar a placa.</li>
      </ul>

      <div className="gas-grid">
        {SENSORS.map((sensor) => {
          const enabled = !!silo[sensor.flag];
          const l = limits[sensor.metric];
          const id = `${sensor.metric}-${silo.id}`;
          return (
            <section key={sensor.metric} className="gas-sensor">
              <label className="check-line">
                <input
                  type="checkbox"
                  checked={enabled}
                  disabled={busy === sensor.metric}
                  onChange={(e) => setEnabled(sensor, e.target.checked)}
                />
                <strong>Habilitar {sensor.title}</strong>
              </label>

              {!enabled && <p className="note-line">Desabilitado: a placa não lê este sensor, o painel não mostra valores novos e as regras dele ficam sem efeito.</p>}

              {enabled && (
                <>
                  <div className="gas-levels">
                    <div className="gas-level gas-level-yellow">
                      <div className="gas-level-title">
                        <span className="gas-dot" aria-hidden="true" /> Alerta (amarelo)
                      </div>
                      <label htmlFor={`y-${id}`}>
                        Amarelo (alerta) a partir de
                        <input id={`y-${id}`} type="number" step="any" value={l.yellow} onChange={(e) => patch(sensor.metric, { yellow: e.target.value })} />
                      </label>
                      <label className="check-line" htmlFor={`yb-${id}`}>
                        <input id={`yb-${id}`} type="checkbox" checked={l.yellowBuzzer} onChange={(e) => patch(sensor.metric, { yellowBuzzer: e.target.checked })} />
                        Buzzer apita no amarelo
                      </label>
                    </div>
                    <div className="gas-level gas-level-red">
                      <div className="gas-level-title">
                        <span className="gas-dot" aria-hidden="true" /> Alarme (vermelho)
                      </div>
                      <label htmlFor={`r-${id}`}>
                        Vermelho (alarme) a partir de
                        <input id={`r-${id}`} type="number" step="any" value={l.red} onChange={(e) => patch(sensor.metric, { red: e.target.value })} />
                      </label>
                      <label className="check-line" htmlFor={`rb-${id}`}>
                        <input id={`rb-${id}`} type="checkbox" checked={l.redBuzzer} onChange={(e) => patch(sensor.metric, { redBuzzer: e.target.checked })} />
                        Buzzer apita no vermelho
                      </label>
                    </div>
                  </div>
                  <div className="form-actions">
                    <button className="primary" disabled={busy === sensor.metric} onClick={() => saveLimits(sensor)}>
                      {busy === sensor.metric ? 'Salvando...' : `Salvar limites de ${sensor.short}`}
                    </button>
                    {saved === sensor.metric && <span className="tag ok">Salvo e enviado à placa</span>}
                  </div>
                  <p className="note-line">Deixe um limite em branco para não usar aquele nível. Abaixo do amarelo, o LED fica verde.</p>
                </>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
