import { FormEvent, useEffect, useState } from 'react';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';

export default function Login() {
  const {
    signIn,
    register,
    selectCompany,
    createCompany,
    cancelPendingLogin,
    pendingCompanies,
    loading,
    error
  } = useAuth();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newCompanyName, setNewCompanyName] = useState('');
  // Se o servidor não responder, assume cadastro aberto (comportamento antigo).
  const [registrationOpen, setRegistrationOpen] = useState(true);

  useEffect(() => {
    api
      .get<{ registrationOpen?: boolean }>('/auth/config')
      .then(({ data }) => setRegistrationOpen(data?.registrationOpen !== false))
      .catch(() => undefined);
  }, []);

  async function submitCredentials(e: FormEvent) {
    e.preventDefault();
    try {
      if (mode === 'login') {
        await signIn(email, password);
      } else {
        await register(name, email, password);
      }
    } catch {
      // erro já fica disponível em `error`, vindo do contexto
    }
  }

  async function submitCompanySelection(companyId: number) {
    try {
      await selectCompany(companyId);
    } catch {
      // idem
    }
  }

  async function submitNewCompany(e: FormEvent) {
    e.preventDefault();
    if (!newCompanyName.trim()) return;
    try {
      await createCompany(newCompanyName.trim());
    } catch {
      // idem
    }
  }

  // Etapa 2a: usuário tem mais de uma empresa - precisa escolher.
  if (pendingCompanies && pendingCompanies.length > 0) {
    return (
      <div className="login-page">
        <div className="login-card">
          <h1>Silos Guard</h1>
          <p>Escolha a empresa que deseja acessar.</p>
          {error && <div className="error">{error}</div>}
          <div className="page">
            {pendingCompanies.map((company) => (
              <button
                key={company.id}
                className="primary"
                disabled={loading}
                onClick={() => submitCompanySelection(company.id)}
              >
                {company.name} ({company.profile === 'admin' ? 'administrador' : 'operador'})
              </button>
            ))}
          </div>
          <button type="button" onClick={cancelPendingLogin} disabled={loading}>
            Voltar
          </button>
        </div>
      </div>
    );
  }

  // Etapa 2b: usuário autenticado (login ou cadastro novo) mas sem
  // nenhuma empresa ainda - precisa criar a primeira.
  if (pendingCompanies && pendingCompanies.length === 0) {
    return (
      <div className="login-page">
        <form className="login-card" onSubmit={submitNewCompany}>
          <h1>Silos Guard</h1>
          <p>Você ainda não tem uma empresa. Crie a primeira para continuar.</p>
          {error && <div className="error">{error}</div>}
          <input
            required
            placeholder="Nome da empresa"
            value={newCompanyName}
            onChange={(e) => setNewCompanyName(e.target.value)}
          />
          <button disabled={loading}>{loading ? 'Criando...' : 'Criar empresa'}</button>
          <button type="button" onClick={cancelPendingLogin} disabled={loading}>
            Voltar
          </button>
        </form>
      </div>
    );
  }

  // Etapa 1: login ou criação de conta.
  return (
    <div className="login-page">
      <form className="login-card" onSubmit={submitCredentials}>
        <h1>Silos Guard</h1>
        <p>{mode === 'login' ? 'Entre para acessar o monitoramento.' : 'Crie sua conta para começar.'}</p>

        {mode === 'register' && (
          <input
            required
            placeholder="Nome"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        )}
        <input
          required
          type="email"
          placeholder="E-mail"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <input
          required
          type="password"
          placeholder={mode === 'register' ? 'Senha (mínimo 6 caracteres)' : 'Senha'}
          minLength={mode === 'register' ? 6 : undefined}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && <div className="error">{error}</div>}
        <button disabled={loading}>
          {loading ? 'Aguarde...' : mode === 'login' ? 'Entrar' : 'Criar conta'}
        </button>
        {(registrationOpen || mode === 'register') && (
          <button
            type="button"
            onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
            disabled={loading}
          >
            {mode === 'login' ? 'Ainda não tenho conta' : 'Já tenho conta, entrar'}
          </button>
        )}
        {mode === 'login' && (
          <p className="login-hint">
            Esqueceu a senha? Peça ao administrador da sua empresa ou ao superadmin do sistema para gerar uma senha provisória.
          </p>
        )}
        {mode === 'login' && !registrationOpen && (
          <p className="login-hint">O cadastro está fechado. Peça a um administrador para criar o seu acesso.</p>
        )}
      </form>
    </div>
  );
}
