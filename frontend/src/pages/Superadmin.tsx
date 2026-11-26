import { useEffect, useState } from 'react';
import { KeyRound, Power, ShieldCheck, ShieldOff } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import Modal from '../components/Modal';
import { useConfirm } from '../contexts/ConfirmContext';

interface AdminCompany {
  id: number;
  name: string;
  status: 'active' | 'inactive';
  createdAt: string;
  userCount: number | string;
  siloCount: number | string;
  ownerName?: string | null;
  ownerEmail?: string | null;
}

interface AdminUser {
  id: number;
  name: string;
  email: string;
  isSuperAdmin: boolean;
  mustChangePassword?: boolean;
  companies: { id: number; name: string; profile: 'admin' | 'operator' }[];
}

export default function Superadmin() {
  const confirmDialog = useConfirm();
  const { user } = useAuth();
  const [tab, setTab] = useState<'empresas' | 'usuarios'>('empresas');
  const [companies, setCompanies] = useState<AdminCompany[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [error, setError] = useState('');
  const [temp, setTemp] = useState<{ email: string; password: string } | null>(null);

  async function load() {
    try {
      const [c, u] = await Promise.all([
        api.get<AdminCompany[]>('/admin/companies'),
        api.get<AdminUser[]>('/admin/users')
      ]);
      setCompanies(c.data);
      setUsers(u.data);
    } catch {
      setError('Não foi possível carregar os dados do superadmin.');
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function toggleCompany(c: AdminCompany) {
    setError('');
    try {
      await api.patch(`/admin/companies/${c.id}/status`, {
        status: c.status === 'active' ? 'inactive' : 'active'
      });
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Não foi possível alterar a empresa.');
    }
  }

  async function resetPassword(u: AdminUser) {
    if (!(await confirmDialog({ title: 'Gerar senha provisória', message: `Gerar senha provisória para ${u.email}? A senha atual deixa de valer.`, confirmText: 'Gerar senha' }))) return;
    setError('');
    try {
      const { data } = await api.post<{ temporaryPassword: string }>(`/admin/users/${u.id}/reset-password`);
      setTemp({ email: u.email, password: data.temporaryPassword });
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Não foi possível gerar a senha provisória.');
    }
  }

  async function toggleSuper(u: AdminUser) {
    setError('');
    try {
      await api.patch(`/admin/users/${u.id}/super-admin`, { isSuperAdmin: !u.isSuperAdmin });
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Não foi possível alterar o perfil.');
    }
  }

  return (
    <section className="page">
      <div className="page-heading">
        <h2>Superadmin</h2>
      </div>
      {error && <div className="panel error">{error}</div>}

      <div className="segmented" role="group" aria-label="Seção">
        <button className={tab === 'empresas' ? 'active' : ''} onClick={() => setTab('empresas')}>
          Empresas
        </button>
        <button className={tab === 'usuarios' ? 'active' : ''} onClick={() => setTab('usuarios')}>
          Usuários
        </button>
      </div>

      {tab === 'empresas' && (
        <div className="card">
          <div className="table-scroll">
            <table className="compact">
              <thead>
                <tr>
                  <th>Empresa</th>
                  <th>Responsável</th>
                  <th>Usuários</th>
                  <th>Silos</th>
                  <th>Status</th>
                  <th className="col-actions">Ações</th>
                </tr>
              </thead>
              <tbody>
                {companies.map((c) => (
                  <tr key={c.id}>
                    <td>{c.name}</td>
                    <td className="wrap">
                      {c.ownerName ? (
                        <>
                          <div>{c.ownerName}</div>
                          <div className="sub">{c.ownerEmail}</div>
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>{c.userCount}</td>
                    <td>{c.siloCount}</td>
                    <td>
                      <span className={`tag ${c.status === 'active' ? 'ok' : 'muted'}`}>
                        {c.status === 'active' ? 'Ativa' : 'Inativa'}
                      </span>
                    </td>
                    <td className="col-actions">
                      <div className="icon-actions">
                        <button
                          className="icon-btn"
                          onClick={() => toggleCompany(c)}
                          title={c.status === 'active' ? 'Desativar empresa' : 'Ativar empresa'}
                          aria-label={c.status === 'active' ? 'Desativar empresa' : 'Ativar empresa'}
                        >
                          <Power size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'usuarios' && (
        <div className="card">
          <div className="table-scroll">
            <table className="compact">
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>E-mail</th>
                  <th>Empresas</th>
                  <th className="col-actions">Ações</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div>{u.name}</div>
                      <div className="tag-row">
                        {String(u.id) === user?.id && <span className="tag ok">Você</span>}
                        {u.isSuperAdmin && <span className="tag warn">Superadmin</span>}
                      </div>
                    </td>
                    <td className="wrap">{u.email}</td>
                    <td className="wrap">
                      {u.companies.length === 0
                        ? '—'
                        : u.companies
                            .map((c) => `${c.name} (${c.profile === 'admin' ? 'admin' : 'operador'})`)
                            .join(', ')}
                    </td>
                    <td className="col-actions">
                      <div className="icon-actions">
                        <button
                          className="icon-btn"
                          onClick={() => resetPassword(u)}
                          title="Gerar senha provisória"
                          aria-label="Gerar senha provisória"
                        >
                          <KeyRound size={16} />
                        </button>
                        <button
                          className="icon-btn"
                          onClick={() => toggleSuper(u)}
                          disabled={String(u.id) === user?.id}
                          title={u.isSuperAdmin ? 'Remover superadmin' : 'Tornar superadmin'}
                          aria-label={u.isSuperAdmin ? 'Remover superadmin' : 'Tornar superadmin'}
                        >
                          {u.isSuperAdmin ? <ShieldOff size={16} /> : <ShieldCheck size={16} />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {temp && (
        <Modal title="Senha provisória" onClose={() => setTemp(null)}>
          <p>
            Senha provisória de <b>{temp.email}</b>:
          </p>
          <p>
            <code style={{ fontSize: '1.3rem' }}>{temp.password}</code>
          </p>
          <p>Ela aparece só agora. Passe para a pessoa; no primeiro acesso o sistema pede uma nova senha.</p>
          <div className="form-actions">
            <button className="primary" onClick={() => setTemp(null)}>
              Fechar
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
