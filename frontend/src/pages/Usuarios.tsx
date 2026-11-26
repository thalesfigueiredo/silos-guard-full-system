import { FormEvent, useEffect, useState } from 'react';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import Modal from '../components/Modal';
import type { Company, CompanyUser } from '../types';
import { useConfirm } from '../contexts/ConfirmContext';

interface UserFormState {
  id?: number;
  name: string;
  email: string;
  password: string;
  profile: 'admin' | 'operator';
  companyId: number | '';
}

const emptyForm: UserFormState = { name: '', email: '', password: '', profile: 'operator', companyId: '' };

export default function Usuarios() {
  const confirmDialog = useConfirm();
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<CompanyUser[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [error, setError] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<UserFormState>(emptyForm);
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      const [usersRes, companiesRes] = await Promise.all([
        api.get<CompanyUser[]>('/users'),
        api.get<Company[]>('/companies')
      ]);
      setUsers(usersRes.data);
      setCompanies(companiesRes.data);
    } catch {
      setError('Não foi possível carregar os usuários.');
    }
  }

  useEffect(() => {
    load();
  }, []);

  function profileOf(user: CompanyUser): 'admin' | 'operator' | undefined {
    return user.userCompanies?.[0]?.profile;
  }

  function openCreateForm() {
    setForm({ ...emptyForm, companyId: currentUser?.companyId ?? '' });
    setFormOpen(true);
  }

  function openEditForm(user: CompanyUser) {
    setForm({
      id: user.id,
      name: user.name,
      email: user.email,
      password: '',
      profile: profileOf(user) ?? 'operator',
      companyId: user.userCompanies?.[0]?.companyId ?? ''
    });
    setFormOpen(true);
  }

  async function submitForm(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (form.id) {
        const payload: Record<string, unknown> = { name: form.name, email: form.email, profile: form.profile };
        if (form.password) payload.password = form.password;
        await api.put(`/users/${form.id}`, payload);
      } else {
        await api.post('/users', {
          name: form.name,
          email: form.email,
          password: form.password,
          profile: form.profile,
          ...(form.companyId ? { companyId: Number(form.companyId) } : {})
        });
      }
      setFormOpen(false);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Não foi possível salvar o usuário.');
    } finally {
      setSaving(false);
    }
  }

  async function removeUser(id: number) {
    if (!(await confirmDialog({ title: 'Remover usuário', message: 'Remover este usuário da empresa?', confirmText: 'Remover' }))) return;
    try {
      await api.delete(`/users/${id}`);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Não foi possível remover o usuário.');
    }
  }

  return (
    <section className="page">
      <div className="page-heading">
        <h2>Usuários</h2>
        <button
          className="primary"
          onClick={openCreateForm}
        >
          + Novo usuário
        </button>
      </div>

      {error && <div className="panel error">{error}</div>}

      {formOpen && (
        <Modal title={form.id ? 'Editar usuário' : 'Novo usuário'} onClose={() => setFormOpen(false)}>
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
                E-mail
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </label>
              <label>
                {form.id ? 'Nova senha (deixe em branco para manter)' : 'Senha'}
                <input
                  required={!form.id}
                  type="password"
                  minLength={6}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
              </label>
              <label>
                Perfil
                <select
                  value={form.profile}
                  onChange={(e) => setForm({ ...form, profile: e.target.value as 'admin' | 'operator' })}
                >
                  <option value="operator">Operador</option>
                  <option value="admin">Administrador</option>
                </select>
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

      <div className="card">
        {users.length === 0 ? (
          <p>Nenhum usuário cadastrado ainda.</p>
        ) : (
          <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Nome</th>
                <th>E-mail</th>
                <th>Perfil</th>
                <th className="col-actions">Ações</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td>
                    {user.name} {String(user.id) === currentUser?.id && <span className="tag ok">Você</span>}
                  </td>
                  <td>{user.email}</td>
                  <td>{profileOf(user) === 'admin' ? 'Administrador' : 'Operador'}</td>
                  <td className="col-actions">
                    <button onClick={() => openEditForm(user)}>Editar</button>
                    <button onClick={() => removeUser(user.id)}>Excluir</button>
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
