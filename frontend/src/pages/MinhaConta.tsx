import { FormEvent, useState } from 'react';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import Modal from '../components/Modal';
import { useConfirm } from '../contexts/ConfirmContext';

export default function MinhaConta() {
  const confirmDialog = useConfirm();
  const { user, logout } = useAuth();
  const [modalOpen, setModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  function openModal() {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setError('');
    setModalOpen(true);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');

    if (newPassword.length < 6) {
      setError('A nova senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('A confirmação não bate com a nova senha.');
      return;
    }

    setSaving(true);
    try {
      await api.put('/users/me/password', { currentPassword, newPassword });
      await confirmDialog({ title: 'Senha atualizada', message: 'Sua senha foi alterada. Você vai precisar entrar de novo.', tone: 'info', hideCancel: true, confirmText: 'Entrar de novo' });
      logout();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Não foi possível atualizar a senha.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="page">
      <div className="page-heading">
        <h2>Minha conta</h2>
      </div>

      <div className="card">
        <p>
          <b>Nome:</b> {user?.name}
        </p>
        <p>
          <b>E-mail:</b> {user?.email}
        </p>
        <p>
          <b>Perfil:</b> {user?.profile === 'admin' ? 'Administrador' : 'Operador'}
        </p>
        <div className="card-actions">
          <button onClick={openModal}>Trocar senha</button>
        </div>
      </div>

      {modalOpen && (
        <Modal title="Trocar senha" onClose={() => setModalOpen(false)}>
          <form onSubmit={submit}>
            {error && <div className="panel error">{error}</div>}
            <div className="form-grid">
              <label>
                Senha atual
                <input
                  required
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                />
              </label>
              <label>
                Nova senha
                <input
                  required
                  type="password"
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </label>
              <label>
                Confirmar nova senha
                <input
                  required
                  type="password"
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </label>
            </div>
            <div className="form-actions">
              <button className="primary" disabled={saving}>
                {saving ? 'Salvando...' : 'Trocar senha'}
              </button>
              <button type="button" onClick={() => setModalOpen(false)} disabled={saving}>
                Cancelar
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
