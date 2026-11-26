import { FormEvent, useEffect, useState } from 'react';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { usePolling } from '../hooks/usePolling';
import Modal from '../components/Modal';
import type { Alert, Company, SensorReading, Silo } from '../types';
import { useConfirm } from '../contexts/ConfirmContext';

interface SiloCardData {
  silo: Silo;
  level: number | null;
  status: 'normal' | 'warning' | 'critical';
}

interface SiloFormState {
  id?: number;
  name: string;
  description: string;
  capacity: string;
  unit: 'kg' | 'ton';
  readingIntervalSeconds: string;
  companyId: number | '';
}

const emptyForm: SiloFormState = {
  name: '',
  description: '',
  capacity: '',
  unit: 'ton',
  readingIntervalSeconds: '300',
  companyId: ''
};

function severityToStatus(severity: Alert['severity']): 'warning' | 'critical' {
  return severity === 'critical' ? 'critical' : 'warning';
}

export default function Silos() {
  const confirmDialog = useConfirm();
  const { user } = useAuth();
  const isAdmin = user?.profile === 'admin';
  const [cards, setCards] = useState<SiloCardData[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [error, setError] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<SiloFormState>(emptyForm);
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      const [silosRes, alertsRes] = await Promise.all([
        api.get<Silo[]>('/silos'),
        api.get<Alert[]>('/alerts/active')
      ]);

      const silos = silosRes.data;
      const activeAlerts = alertsRes.data;

      const worstAlertBySilo = new Map<number, Alert['severity']>();
      for (const alert of activeAlerts) {
        const current = worstAlertBySilo.get(alert.siloId);
        if (!current || (current !== 'critical' && alert.severity === 'critical')) {
          worstAlertBySilo.set(alert.siloId, alert.severity);
        }
      }

      const latestReadings = await Promise.all(
        silos.map((silo) =>
          api
            .get<SensorReading>(`/sensor-readings/silo/${silo.id}/latest`)
            .then((r) => r.data)
            .catch(() => null)
        )
      );

      const result: SiloCardData[] = silos.map((silo, index) => {
        const severity = worstAlertBySilo.get(silo.id);
        return {
          silo,
          level: latestReadings[index]?.level != null ? Number(latestReadings[index]?.level) : null,
          status: severity ? severityToStatus(severity) : 'normal'
        };
      });

      setCards(result);
      setError('');
    } catch {
      setError('Não foi possível carregar os silos.');
    }
  }

  usePolling(load, 5000);

  useEffect(() => {
    if (isAdmin) {
      api
        .get<Company[]>('/companies')
        .then((r) => setCompanies(r.data))
        .catch(() => {
          /* silencioso: só afeta o seletor de empresa no formulário */
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function openCreateForm() {
    setForm({ ...emptyForm, companyId: user?.companyId ?? '' });
    setFormOpen(true);
  }

  function openEditForm(silo: Silo) {
    setForm({
      id: silo.id,
      name: silo.name,
      description: silo.description ?? '',
      capacity: String(silo.capacity),
      unit: silo.unit,
      readingIntervalSeconds: String(silo.readingIntervalSeconds ?? 300),
      companyId: silo.companyId ?? ''
    });
    setFormOpen(true);
  }

  async function submitForm(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');

    const payload = {
      name: form.name,
      description: form.description || undefined,
      capacity: Number(form.capacity),
      unit: form.unit,
      readingIntervalSeconds: form.readingIntervalSeconds ? Number(form.readingIntervalSeconds) : undefined,
      ...(!form.id && form.companyId ? { companyId: Number(form.companyId) } : {})
    };

    try {
      if (form.id) {
        await api.put(`/silos/${form.id}`, payload);
      } else {
        await api.post('/silos', payload);
      }
      setFormOpen(false);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Não foi possível salvar o silo.');
    } finally {
      setSaving(false);
    }
  }

  async function removeSilo(id: number) {
    if (!(await confirmDialog({ title: 'Excluir silo', message: 'Remover este silo? Essa ação não pode ser desfeita.' }))) return;
    try {
      await api.delete(`/silos/${id}`);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Não foi possível remover o silo.');
    }
  }

  return (
    <section className="page">
      <div className="page-heading">
        <h2>Silos</h2>
        {isAdmin && (
          <button
            className="primary"
            onClick={openCreateForm}
          >
            + Novo silo
          </button>
        )}
      </div>

      {error && <div className="panel error">{error}</div>}

      {formOpen && (
        <Modal title={form.id ? 'Editar silo' : 'Novo silo'} onClose={() => setFormOpen(false)}>
          <form onSubmit={submitForm}>
            <div className="form-grid">
              {!form.id && companies.length > 1 && (
                <label>
                  Empresa
                  <select
                    required
                    value={form.companyId}
                    onChange={(e) => setForm({ ...form, companyId: Number(e.target.value) })}
                  >
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                Nome
                <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </label>
              <label>
                Descrição
                <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </label>
              <label>
                Capacidade
                <input
                  required
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.capacity}
                  onChange={(e) => setForm({ ...form, capacity: e.target.value })}
                />
              </label>
              <label>
                Unidade
                <select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value as 'kg' | 'ton' })}>
                  <option value="ton">ton</option>
                  <option value="kg">kg</option>
                </select>
              </label>
              <label>
                Intervalo de leitura (segundos)
                <input
                  type="number"
                  min="1"
                  value={form.readingIntervalSeconds}
                  onChange={(e) => setForm({ ...form, readingIntervalSeconds: e.target.value })}
                />
              </label>
            </div>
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

      <div className="page grid">
        {cards.map(({ silo, level, status }) => (
          <div className="card silo" key={silo.id}>
            <h2>{silo.name}</h2>
            {silo.description && <p className="silo-description">{silo.description}</p>}

            <span className="silo-level-label">Nível do silo</span>
            {level != null ? (
              <>
                <strong>{level.toFixed(0)}%</strong>
                <div className="bar">
                  <i style={{ width: `${level}%` }} />
                </div>
              </>
            ) : (
              <p className="silo-no-data">Sem leitura ainda — aguardando o primeiro envio do dispositivo.</p>
            )}
            <span className={`tag ${status === 'normal' ? 'ok' : status === 'warning' ? 'warn' : 'danger'}`}>
              {status === 'normal' ? 'Normal' : status === 'warning' ? 'Atenção' : 'Crítico'}
            </span>

            <dl className="silo-details">
              <div>
                <dt>Capacidade</dt>
                <dd>
                  {silo.capacity} {silo.unit}
                </dd>
              </div>
              <div>
                <dt>Intervalo de leitura</dt>
                <dd>{silo.readingIntervalSeconds ?? 900}s</dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>{silo.status === 'active' ? 'Ativo' : 'Inativo'}</dd>
              </div>
            </dl>

            {isAdmin && (
              <div className="card-actions">
                <button onClick={() => openEditForm(silo)}>Editar</button>
                <button onClick={() => removeSilo(silo.id)}>Excluir</button>
              </div>
            )}
          </div>
        ))}
        {cards.length === 0 && !error && <p>Nenhum silo cadastrado ainda.</p>}
      </div>
    </section>
  );
}
