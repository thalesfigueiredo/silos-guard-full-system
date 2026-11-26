import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import api from '../services/api';
import type { CompanyOption, User } from '../types';

const TOKEN_KEY = 'silos_guard_token';

interface RawLoginUser {
  id: number;
  name: string;
  email: string;
  isSuperAdmin?: boolean;
  mustChangePassword?: boolean;
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  error: string | null;
  // Preenchido quando o login foi válido mas ainda falta escolher/criar
  // uma empresa (usuário sem companyId no token).
  pendingCompanies: CompanyOption[] | null;
  signIn(email: string, password: string): Promise<void>;
  register(name: string, email: string, password: string): Promise<void>;
  selectCompany(companyId: number): Promise<void>;
  createCompany(name: string): Promise<void>;
  cancelPendingLogin(): void;
  // Usados já logado (não durante o onboarding): trocar de empresa ativa
  // ou criar mais uma empresa para o mesmo usuário.
  switchCompany(companyId: number): Promise<void>;
  addCompany(name: string): Promise<void>;
  signOut(): void;
  logout(): void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function decodeTokenPayload(token: string): Record<string, unknown> | null {
  try {
    const payloadBase64 = token.split('.')[1];
    return JSON.parse(atob(payloadBase64.replace(/-/g, '+').replace(/_/g, '/')));
  } catch {
    return null;
  }
}

function decodeCompanyId(token: string): number | undefined {
  const payload = decodeTokenPayload(token);
  return payload && typeof payload.companyId === 'number' ? payload.companyId : undefined;
}

function decodeProfile(token: string): 'admin' | 'operator' | undefined {
  const payload = decodeTokenPayload(token);
  return payload && (payload.profile === 'admin' || payload.profile === 'operator')
    ? payload.profile
    : undefined;
}

function decodeCompanyName(token: string): string | undefined {
  const payload = decodeTokenPayload(token);
  return payload && typeof payload.companyName === 'string' ? payload.companyName : undefined;
}

// Restaura a sessão ao recarregar a página (F5): usa o token guardado se ele ainda é válido.
// Nome e e-mail não vão no token; são buscados em /users/me logo depois.
function userFromStoredToken(): User | null {
  try {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) return null;
    const payload = decodeTokenPayload(token);
    if (!payload) return null;
    const exp = typeof payload.exp === 'number' ? payload.exp * 1000 : 0;
    const companyId = decodeCompanyId(token);
    if (!payload.sub || (exp && exp < Date.now())) {
      localStorage.removeItem(TOKEN_KEY);
      return null;
    }
    return {
      id: String(payload.sub),
      name: '',
      email: '',
      companyId,
      companyName: decodeCompanyName(token),
      profile: decodeProfile(token),
      // Token sem empresa só é guardado para superadmin; /users/me confirma logo em seguida.
      isSuperAdmin: companyId === undefined ? true : undefined
    };
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(userFromStoredToken);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingCompanies, setPendingCompanies] = useState<CompanyOption[] | null>(null);

  // Se a sessão veio do token guardado, completa nome e e-mail; se o servidor recusar
  // o token (expirou, senha trocada), volta para a tela de login.
  useEffect(() => {
    if (!user || user.name) return;
    let cancelled = false;
    api
      .get<{ id: number; name: string; email: string; isSuperAdmin?: boolean; mustChangePassword?: boolean }>('/users/me')
      .then(({ data }) => {
        if (cancelled) return;
        // Sessão sem empresa só vale para superadmin.
        if (!data.isSuperAdmin && user.companyId === undefined) {
          localStorage.removeItem(TOKEN_KEY);
          setUser(null);
          return;
        }
        setUser((u) =>
            u
              ? {
                  ...u,
                  name: data.name,
                  email: data.email,
                  isSuperAdmin: !!data.isSuperAdmin,
                  mustChangePassword: !!data.mustChangePassword
                }
              : u
          );
      })
      .catch((err) => {
        if (!cancelled && err?.response?.status === 401) setUser(null);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // Guardados apenas em memória (nunca em localStorage) enquanto o login
  // não é concluído com uma empresa definida.
  const [interimToken, setInterimToken] = useState<string | null>(null);
  const [pendingUser, setPendingUser] = useState<RawLoginUser | null>(null);

  function finishLogin(token: string, rawUser: RawLoginUser) {
    localStorage.setItem(TOKEN_KEY, token);
    setUser({
      id: String(rawUser.id),
      name: rawUser.name,
      email: rawUser.email,
      companyId: decodeCompanyId(token),
      companyName: decodeCompanyName(token),
      profile: decodeProfile(token),
      isSuperAdmin: !!rawUser.isSuperAdmin,
      mustChangePassword: !!rawUser.mustChangePassword
    });
    setPendingCompanies(null);
    setInterimToken(null);
    setPendingUser(null);
    setError(null);
  }

  async function signIn(email: string, password: string) {
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.post('/auth/login', { email, password });
      const companyId = data.token ? decodeCompanyId(data.token) : undefined;

      if (data.token && companyId !== undefined) {
        finishLogin(data.token, data.user);
        return;
      }

      // Superadmin sem empresa vinculada entra direto: ele só administra o sistema.
      if (data.token && data.user?.isSuperAdmin && (!data.companies || data.companies.length === 0)) {
        finishLogin(data.token, data.user);
        return;
      }

      // Usuário válido, mas sem empresa definida: guarda o estado
      // intermediário e deixa a tela de login pedir a próxima etapa.
      setInterimToken(data.token ?? null);
      setPendingUser(data.user ?? null);
      setPendingCompanies(Array.isArray(data.companies) ? data.companies : []);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Não foi possível entrar. Verifique suas credenciais.');
      throw err;
    } finally {
      setLoading(false);
    }
  }

  async function register(name: string, email: string, password: string) {
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.post('/auth/register', { name, email, password });
      // O registro volta sem empresa vinculada (companies: []) e cai na tela de
      // "criar empresa", exceto para o superadmin, que entra direto.
      if (data.token && data.user?.isSuperAdmin) {
        finishLogin(data.token, data.user);
        return;
      }
      setInterimToken(data.token ?? null);
      setPendingUser(data.user ?? null);
      setPendingCompanies(Array.isArray(data.companies) ? data.companies : []);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Não foi possível criar a conta.');
      throw err;
    } finally {
      setLoading(false);
    }
  }

  async function selectCompany(companyId: number) {
    if (!interimToken) {
      setError('Sessão expirada, faça login novamente.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.post(
        '/auth/select-company',
        { companyId },
        { headers: { Authorization: `Bearer ${interimToken}` } }
      );
      finishLogin(data.token, data.user);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Não foi possível selecionar a empresa.');
      throw err;
    } finally {
      setLoading(false);
    }
  }

  async function createCompany(name: string) {
    if (!interimToken || !pendingUser) {
      setError('Sessão expirada, faça login novamente.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.post(
        '/companies',
        { name },
        { headers: { Authorization: `Bearer ${interimToken}` } }
      );
      finishLogin(data.token, pendingUser);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Não foi possível criar a empresa.');
      throw err;
    } finally {
      setLoading(false);
    }
  }

  // Troca de empresa ativa já logado (usa o token da sessão atual,
  // anexado automaticamente pelo interceptor do axios).
  async function switchCompany(companyId: number) {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.post('/auth/select-company', { companyId });
      finishLogin(data.token, data.user);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Não foi possível trocar de empresa.');
      throw err;
    } finally {
      setLoading(false);
    }
  }

  // Cria mais uma empresa para o usuário já logado e entra nela.
  async function addCompany(name: string) {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.post('/companies', { name });
      finishLogin(data.token, {
        id: Number(user.id),
        name: user.name,
        email: user.email,
        isSuperAdmin: user.isSuperAdmin,
        mustChangePassword: user.mustChangePassword
      });
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Não foi possível criar a empresa.');
      throw err;
    } finally {
      setLoading(false);
    }
  }

  function cancelPendingLogin() {
    setInterimToken(null);
    setPendingUser(null);
    setPendingCompanies(null);
    setError(null);
  }

  function signOut() {
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
    cancelPendingLogin();
  }

  const value = useMemo(
    () => ({
      user,
      loading,
      error,
      pendingCompanies,
      signIn,
      register,
      selectCompany,
      createCompany,
      cancelPendingLogin,
      switchCompany,
      addCompany,
      signOut,
      logout: signOut
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user, loading, error, pendingCompanies, interimToken, pendingUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
