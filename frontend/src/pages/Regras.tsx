import { FormEvent, useEffect, useState } from 'react';
import api from '../services/api';
import Modal from '../components/Modal';
import GasSensores from '../components/GasSensores';
import { CONDITION_SYMBOL, METRIC_LABEL, METRIC_UNIT, SEVERITY_LABEL } from '../utils/format';
import type { AlertCondition, AlertMetric, AlertRule, AlertSeverity, Silo } from '../types';
import { useConfirm } from '../contexts/ConfirmContext';

interface RuleForm {
  id?: number;
  name: string;
  siloId: number | '';
  metric: AlertMetric;
  condition: AlertCondition;
  threshold: string;
  severity: AlertSeverity;
  isActive: boolean;
  buzzer: boolean;
}

const emptyForm: RuleForm = {
  name: '',
  siloId: '',
  metric: 'temperature',
  condition: 'greater_than',
  threshold: '',
  severity: 'warning',
  isActive: true,
  buzzer: false
};

const SEVERITY_TAG = { critical: 'danger', warning: 'warn', info: 'ok' } as const;

const METRIC_HINT: Record<AlertMetric, string> = {
  temperature: 'Em °C.',
  humidity: 'Em %. O DHT11 mede a umidade relativa do ar dentro do silo, não a umidade do grão.',
  luminosity: 'Valor bruto do LDR no divisor de tensão (0 a 4095).',
  level: 'Em % (0 a 100), lido no potenciômetro.',
  smoke: 'Valor bruto do MQ-2 (0 a 4095), sem calibração em ppm. Veja o valor do ar limpo antes de definir o limite.'
};

export default function Regras() {
  const confirmDialog = useConfirm();
  const [rules, setRules] = useState<AlertRule[]>([]);
  const [silos, setSilos] = useState<Silo[]>([]);
  const [error, setError] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<RuleForm>(emptyForm);
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      const [rulesRes, silosRes] = await Promise.all([api.get<AlertRule[]>('/alert-rules'), api.get<Silo[]>('/silos')]);
      setRules(rulesRes.data);
      setSilos(silosRes.data);
      setError('');
    } catch {
      setError('Não foi possível carregar as regras.');
    }
  }

  useEffect(() => {
    load();
  }, []);

  const siloName = (id: number) => silos.find((silo) => silo.id === id)?.name ?? `#${id}`;

  function openCreate() {
    setForm({ ...emptyForm, siloId: silos[0]?.id ?? '' });
    setFormOpen(true);
  }

  function openEdit(rule: AlertRule) {
    setForm({
      id: rule.id,
      name: rule.name,
      siloId: rule.siloId,
      metric: rule.metric,
      condition: rule.condition,
      threshold: String(rule.threshold),
      severity: rule.severity,
      isActive: rule.isActive,
      buzzer: rule.buzzer ?? rule.severity === 'critical'
    });
    setFormOpen(true);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (form.siloId === '') {
      setError('Cadastre um silo antes de criar uma regra.');
      return;
    }

    setSaving(true);
    setError('');

    const base = {
      name: form.name,
      metric: form.metric,
      condition: form.condition,
      threshold: Number(form.threshold),
      severity: form.severity,
      isActive: form.isActive,
      buzzer: form.buzzer
    };

    try {
      if (form.id) {
        await api.put(`/alert-rules/${form.id}`, base);
      } else {
        await api.post('/alert-rules', { ...base, siloId: Number(form.siloId) });
      }
      setFormOpen(false);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Não foi possível salvar a regra.');
    } finally {
      setSaving(false);
    }
  }

  async function toggle(rule: AlertRule) {
    try {
      await api.put(`/alert-rules/${rule.id}`, { isActive: !rule.isActive });
      await load();
    } catch {
      setError('Não foi possível alterar a regra.');
    }
  }

  async function remove(rule: AlertRule) {
    if (!(await confirmDialog({ title: 'Excluir regra', message: `Remover a regra "${rule.name}"?` }))) return;
    try {
      await api.delete(`/alert-rules/${rule.id}`);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Não foi possível remover a regra.');
    }
  }

  return (
    <section className="page">
      <div className="page-heading">
        <h2>Regras de alerta</h2>
        <button className="primary" onClick={openCreate}>
          + Nova regra
        </button>
      </div>

      <p className="live-note">
        O backend avalia estas regras a cada leitura recebida, e a placa recebe as mesmas regras por MQTT para o alarme sonoro e visual, na hora e sem regravar. Sem regras ativas, ela usa os limites padrão do firmware.
      </p>

      {error && <div className="panel error">{error}</div>}

      <GasSensores silos={silos} rules={rules} onChanged={load} onError={setError} />

      {formOpen && (
        <Modal title={form.id ? 'Editar regra' : 'Nova regra'} onClose={() => setFormOpen(false)}>
          <form onSubmit={submit}>
            <div className="form-grid">
              <label>
                Nome
                <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </label>
              <label>
                Silo
                <select
                  required
                  disabled={!!form.id}
                  value={form.siloId}
                  onChange={(e) => setForm({ ...form, siloId: Number(e.target.value) })}
                >
                  {silos.map((silo) => (
                    <option key={silo.id} value={silo.id}>
                      {silo.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Medida
                <select value={form.metric} onChange={(e) => setForm({ ...form, metric: e.target.value as AlertMetric })}>
                  {(Object.keys(METRIC_LABEL) as AlertMetric[]).map((metric) => (
                    <option key={metric} value={metric}>
                      {METRIC_LABEL[metric]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Condição
                <select value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value as AlertCondition })}>
                  {(Object.keys(CONDITION_SYMBOL) as AlertCondition[]).map((condition) => (
                    <option key={condition} value={condition}>
                      {CONDITION_SYMBOL[condition]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Limite
                <input
                  required
                  type="number"
                  step="any"
                  value={form.threshold}
                  onChange={(e) => setForm({ ...form, threshold: e.target.value })}
                />
              </label>
              <label>
                Gravidade
                <select value={form.severity} onChange={(e) =>
                    setForm({ ...form, severity: e.target.value as AlertSeverity, buzzer: e.target.value === 'critical' })
                  }
                >
                  {(Object.keys(SEVERITY_LABEL) as AlertSeverity[]).map((severity) => (
                    <option key={severity} value={severity}>
                      {SEVERITY_LABEL[severity]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="check-line">
              <input type="checkbox" checked={form.buzzer} onChange={(e) => setForm({ ...form, buzzer: e.target.checked })} />
              Buzzer apita quando esta regra disparar
            </label>
            <p className="note-line">{METRIC_HINT[form.metric]}</p>
            <div className="form-actions">
              <button className="primary" disabled={saving}>
                {saving ? 'Salvando...' : 'Salvar'}
              </button>
              <button type="button" onClick={() => setFormOpen(false)} disabled={saving}>
                Cancelar
              </button>
            </div>
          </form>
        </Modal>
      )}

      <div className="card">
        {rules.length === 0 ? (
          <p>Nenhuma regra cadastrada. Sem regras, o painel não gera alertas e a placa usa os limites padrão do firmware.</p>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>Silo</th>
                  <th>Condição</th>
                  <th>Gravidade</th>
                  <th>Buzzer</th>
                  <th>Status</th>
                  <th className="col-actions">Ações</th>
                </tr>
              </thead>
              <tbody>
                {rules.map((rule) => (
                  <tr key={rule.id}>
                    <td>{rule.name}</td>
                    <td>{siloName(rule.siloId)}</td>
                    <td>
                      {METRIC_LABEL[rule.metric]} {CONDITION_SYMBOL[rule.condition]} {Number(rule.threshold)}
                      {METRIC_UNIT[rule.metric] ? ` ${METRIC_UNIT[rule.metric]}` : ''}
                    </td>
                    <td>
                      <span className={`tag ${SEVERITY_TAG[rule.severity]}`}>{SEVERITY_LABEL[rule.severity]}</span>
                    </td>
                    <td>{(rule.buzzer ?? rule.severity === 'critical') ? 'Apita' : 'Mudo'}</td>
                    <td>
                      <span className={`tag ${rule.isActive ? 'ok' : 'muted'}`}>{rule.isActive ? 'Ativa' : 'Desativada'}</span>
                    </td>
                    <td className="col-actions">
                      <button onClick={() => toggle(rule)}>{rule.isActive ? 'Desativar' : 'Ativar'}</button>
                      <button onClick={() => openEdit(rule)}>Editar</button>
                      <button onClick={() => remove(rule)}>Excluir</button>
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
