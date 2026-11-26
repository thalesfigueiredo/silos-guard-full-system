import { FormEvent, useEffect, useState } from 'react';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import Modal from '../components/Modal';
import type { Company } from '../types';
import { useConfirm } from '../contexts/ConfirmContext';

interface CompanyFormState {
  id?: number;
  name: string;
  document: string;
  email: string;
  phone: string;
  status: 'active' | 'inactive';
}

const emptyForm: CompanyFormState = { name: '', document: '', email: '', phone: '', status: 'active' };

export default function Empresas() {
  const confirmDialog = useConfirm();
  const { user, switchCompany, addCompany, loading } = useAuth();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [error, setError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [editForm, setEditForm] = useState<CompanyFormState | null>(null);
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      const { data } = await api.get<Company[]>('/companies');
      setCompanies(data);
    } catch {
      setError('Não foi possível carregar as empresas.');
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleSwitch(companyId: number) {
    if (companyId === user?.companyId) return;
    try {
      await switchCompany(companyId);
    } catch {
      // erro já fica no estado do contexto
    }
  }

  async function submitNewCompany(e: FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    try {
      await addCompany(newName.trim());
      setCreateOpen(false);
      setNewName('');
      await load();
    } catch {
      // idem
    }
  }

  function openEditForm(company: Company) {
    setEditForm({
      id: company.id,
      name: company.name,
      document: company.document ?? '',
      email: company.email ?? '',
      phone: company.phone ?? '',
      status: company.status
    });
  }

  async function submitEditForm(e: FormEvent) {
    e.preventDefault();
    if (!editForm) return;
    setSaving(true);
    setError('');
    try {
      await api.put(`/companies/${editForm.id}`, {
        name: editForm.name,
        document: editForm.document || null,
        email: editForm.email || null,
        phone: editForm.phone || null,
        status: editForm.status
      });
      setEditForm(null);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Não foi possível salvar a empresa.');
    } finally {
      setSaving(false);
    }
  }

  async function removeCompany(company: Company) {
    if (company.id === user?.companyId) {
      setError('Não é possível excluir a empresa que você está usando no momento. Troque de empresa antes.');
      return;
    }
    if (!(await confirmDialog({ title: 'Excluir empresa', message: `Remover a empresa "${company.name}"? Isso apaga os silos e dados associados a ela.` }))) return;
    try {
      await api.delete(`/companies/${company.id}`);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Não foi possível remover a empresa.');
    }
  }

  return (
    <section className="page">
      <div className="page-heading">
        <h2>Empresas</h2>
        <button
          className="primary"
          onClick={() => setCreateOpen(true)}
        >
          + Nova empresa
        </button>
      </div>

      {error && <div className="panel error">{error}</div>}

      {createOpen && (
        <Modal title="Nova empresa" onClose={() => setCreateOpen(false)}>
          <form onSubmit={submitNewCompany}>
            <p>Você entra automaticamente na empresa assim que ela é criada.</p>
            <div className="form-grid">
              <label>
                Nome
                <input required value={newName} onChange={(e) => setNewName(e.target.value)} />
              </label>
            </div>
            <div className="form-actions">
              <button className="primary" disabled={loading}>
                {loading ? 'Criando...' : 'Criar e entrar'}
              </button>
              <button type="button" onClick={() => setCreateOpen(false)} disabled={loading}>
                Cancelar
              </button>
            </div>
          </form>
        </Modal>
      )}

      {editForm && (
        <Modal title="Editar empresa" onClose={() => setEditForm(null)}>
          <form onSubmit={submitEditForm}>
            <div className="form-grid">
              <label>
                Nome
                <input required value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} />
              </label>
              <label>
                Documento (CNPJ)
                <input value={editForm.document} onChange={(e) => setEditForm({ ...editForm, document: e.target.value })} />
              </label>
              <label>
                E-mail
                <input
                  type="email"
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                />
              </label>
              <label>
                Telefone
                <input value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} />
              </label>
              <label>
                Status
                <select
                  value={editForm.status}
                  onChange={(e) => setEditForm({ ...editForm, status: e.target.value as 'active' | 'inactive' })}
                >
                  <option value="active">Ativa</option>
                  <option value="inactive">Inativa</option>
                </select>
              </label>
            </div>
            <div className="form-actions">
              <button className="primary" disabled={saving}>
                {saving ? 'Salvando...' : 'Salvar'}
              </button>
              <button type="button" onClick={() => setEditForm(null)} disabled={saving}>
                Cancelar
              </button>
            </div>
          </form>
        </Modal>
      )}

      <div className="card">
        {companies.length === 0 ? (
          <p>Nenhuma empresa encontrada.</p>
        ) : (
          <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Nome</th>
                <th>Status</th>
                <th className="col-actions">Ações</th>
              </tr>
            </thead>
            <tbody>
              {companies.map((company) => {
                const isCurrent = company.id === user?.companyId;
                return (
                  <tr key={company.id}>
                    <td>
                      {company.name} {isCurrent && <span className="tag ok">Empresa atual</span>}
                    </td>
                    <td>{company.status === 'active' ? 'Ativa' : 'Inativa'}</td>
                    <td className="col-actions">
                      {!isCurrent && (
                        <button disabled={loading} onClick={() => handleSwitch(company.id)}>
                          Entrar nesta empresa
                        </button>
                      )}
                      <button onClick={() => openEditForm(company)}>Editar</button>
                      <button onClick={() => removeCompany(company)}>Excluir</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        )}
      </div>
    </section>
  );
}
