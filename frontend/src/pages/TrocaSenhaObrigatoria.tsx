import { FormEvent, useState } from 'react';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';

// Tela única mostrada enquanto a senha for provisória.
export default function TrocaSenhaObrigatoria() {
  const { user, logout } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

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
    if (newPassword === currentPassword) {
      setError('Escolha uma senha diferente da provisória.');
      return;
    }
    setSaving(true);
    try {
      await api.put('/users/me/password', { currentPassword, newPassword });
      logout();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Não foi possível atualizar a senha.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={submit}>
        <h1>Silos Guard</h1>
        <p>
          Olá{user?.name ? `, ${user.name}` : ''}. Sua senha é provisória. Defina uma nova para continuar; depois
          você entra de novo com ela.
        </p>
        {error && <div className="error">{error}</div>}
        <input
          required
          type="password"
          placeholder="Senha provisória (atual)"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
        />
        <input
          required
          type="password"
          minLength={6}
          placeholder="Nova senha (mínimo 6 caracteres)"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
        />
        <input
          required
          type="password"
          minLength={6}
          placeholder="Confirmar nova senha"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
        />
        <button disabled={saving}>{saving ? 'Salvando...' : 'Trocar senha'}</button>
        <button type="button" onClick={logout} disabled={saving}>
          Sair
        </button>
      </form>
    </div>
  );
}
