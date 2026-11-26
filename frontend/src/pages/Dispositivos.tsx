import { FormEvent, useState } from 'react';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { usePolling } from '../hooks/usePolling';
import Modal from '../components/Modal';
import FirmwareConfig from '../components/FirmwareConfig';
import type { BrokerInfo, Device, Silo } from '../types';
import { useConfirm } from '../contexts/ConfirmContext';

interface NewDeviceCredentials {
  deviceName: string;
  deviceKey: string;
  token: string;
}

export default function Dispositivos() {
  const confirmDialog = useConfirm();
  const { user } = useAuth();
  const isAdmin = user?.profile === 'admin';
  const [devices, setDevices] = useState<Device[]>([]);
  const [silos, setSilos] = useState<Silo[]>([]);
  const [error, setError] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState('');
  const [siloId, setSiloId] = useState<number | ''>('');
  const [saving, setSaving] = useState(false);
  const [newCredentials, setNewCredentials] = useState<NewDeviceCredentials | null>(null);
  const [brokerInfo, setBrokerInfo] = useState<BrokerInfo | null>(null);
  const [showBroker, setShowBroker] = useState(false);

  async function load() {
    try {
      const [devicesRes, silosRes] = await Promise.all([
        api.get<Device[]>('/devices'),
        api.get<Silo[]>('/silos')
      ]);
      setDevices(devicesRes.data);
      setSilos(silosRes.data);
      setError('');
      if (!brokerInfo) {
        // Informação auxiliar: se falhar, a tela segue funcionando sem o bloco.
        api.get<BrokerInfo>('/devices/broker-info').then((r) => setBrokerInfo(r.data)).catch(() => {});
      }
    } catch {
      setError('Não foi possível carregar os dispositivos.');
    }
  }

  usePolling(load, 5000);

  function siloName(id: number): string {
    return silos.find((s) => s.id === id)?.name ?? `#${id}`;
  }

  function openCreateForm() {
    setName('');
    setSiloId(silos[0]?.id ?? '');
    setFormOpen(true);
  }

  async function submitForm(e: FormEvent) {
    e.preventDefault();
    if (!siloId) {
      setError('Cadastre um silo antes de cadastrar um dispositivo.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const { data } = await api.post('/devices', { name, siloId });
      setNewCredentials({
        deviceName: data.device.name,
        deviceKey: data.device.deviceKey,
        token: data.token
      });
      setFormOpen(false);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Não foi possível cadastrar o dispositivo.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(device: Device) {
    const nextStatus = device.status === 'active' ? 'inactive' : 'active';
    try {
      await api.put(`/devices/${device.id}`, { status: nextStatus });
      await load();
    } catch {
      setError('Não foi possível atualizar o status do dispositivo.');
    }
  }

  async function removeDevice(id: number) {
    if (!(await confirmDialog({ title: 'Excluir dispositivo', message: 'Remover este dispositivo? A placa física para de conseguir enviar leituras até ser recadastrada.' }))) return;
    try {
      await api.delete(`/devices/${id}`);
      await load();
    } catch {
      setError('Não foi possível remover o dispositivo.');
    }
  }

  return (
    <section className="page">
      <div className="page-heading">
        <h2>Dispositivos</h2>
        {isAdmin && (
          <button
            className="primary"
            onClick={openCreateForm}
          >
            + Novo dispositivo
          </button>
        )}
      </div>

      {error && <div className="panel error">{error}</div>}

      {isAdmin && !newCredentials && (
        <div className="card">
          <button type="button" onClick={() => setShowBroker((v) => !v)} aria-expanded={showBroker}>
            {showBroker ? 'Ocultar dados do broker' : 'Dados do broker para o firmware (IP do servidor MQTT)'}
          </button>
          {showBroker && <FirmwareConfig info={brokerInfo} />}
        </div>
      )}

      {newCredentials && (
        <div className="card credentials-card">
          <h2>Dispositivo "{newCredentials.deviceName}" cadastrado</h2>
          <p>
            Copie estes dados para o <code>config.h</code> do firmware agora — <b>o token não será exibido de
            novo</b>.
          </p>
          <p>
            <b>DEVICE_KEY:</b> <code>{newCredentials.deviceKey}</code>
          </p>
          <p>
            <b>DEVICE_TOKEN:</b> <code>{newCredentials.token}</code>
          </p>
          <FirmwareConfig info={brokerInfo} deviceKey={newCredentials.deviceKey} token={newCredentials.token} />
          <button onClick={() => setNewCredentials(null)}>Já copiei, fechar</button>
        </div>
      )}

      {formOpen && (
        <Modal title="Novo dispositivo" onClose={() => setFormOpen(false)}>
          <form onSubmit={submitForm}>
            {silos.length === 0 ? (
              <p>Cadastre um silo antes de cadastrar um dispositivo.</p>
            ) : (
              <div className="form-grid">
                <label>
                  Nome
                  <input required placeholder="ESP32 - Silo 1" value={name} onChange={(e) => setName(e.target.value)} />
                </label>
                <label>
                  Silo
                  <select required value={siloId} onChange={(e) => setSiloId(Number(e.target.value))}>
                    {silos.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
            <div className="form-actions">
              <button className="primary" disabled={saving || silos.length === 0}>
                {saving ? 'Cadastrando...' : 'Cadastrar'}
              </button>
              <button type="button" onClick={() => setFormOpen(false)} disabled={saving}>
                Cancelar
              </button>
            </div>
          </form>
        </Modal>
      )}

      <div className="card">
        {devices.length === 0 ? (
          <p>Nenhum dispositivo cadastrado ainda.</p>
        ) : (
          <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Nome</th>
                <th>Silo</th>
                <th>Conexão</th>
                <th>Status</th>
                <th>Última leitura</th>
                {isAdmin && <th className="col-actions">Ações</th>}
              </tr>
            </thead>
            <tbody>
              {devices.map((device) => (
                <tr key={device.id}>
                  <td>{device.name}</td>
                  <td>{siloName(device.siloId)}</td>
                  <td>
                    <span className={`tag ${device.online ? 'ok' : 'danger'}`}>
                      {device.online ? 'Online' : 'Offline'}
                    </span>
                  </td>
                  <td>
                    <span className={`tag ${device.status === 'active' ? 'ok' : 'warn'}`}>
                      {device.status === 'active' ? 'Ativo' : 'Inativo'}
                    </span>
                  </td>
                  <td>{device.lastSeenAt ? new Date(device.lastSeenAt).toLocaleString('pt-BR') : 'nunca'}</td>
                  {isAdmin && (
                    <td className="col-actions">
                      <button onClick={() => toggleStatus(device)}>
                        {device.status === 'active' ? 'Desativar' : 'Ativar'}
                      </button>
                      <button onClick={() => removeDevice(device.id)}>Excluir</button>
                    </td>
                  )}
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
