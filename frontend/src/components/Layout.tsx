import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Boxes,
  Activity,
  AlertTriangle,
  FileText,
  ShieldCheck,
  Cpu,
  Users,
  Building2,
  UserCircle,
  SlidersHorizontal,
  Crown,
  Sun,
  Moon
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { applyTheme, getTheme } from '../theme/theme';
import { useAuth } from '../contexts/AuthContext';
import { useAlertWatcher } from '../hooks/useAlertWatcher';
import ToastStack from './ToastStack';
import RefreshSelector from './RefreshSelector';

const commonLinks = [
  ['/', 'Dashboard', LayoutDashboard],
  ['/sensores', 'Sensores', Activity],
  ['/silos', 'Silos', Boxes],
  ['/dispositivos', 'Dispositivos', Cpu],
  ['/alertas', 'Alertas', AlertTriangle],
  ['/relatorios', 'Relatórios', FileText]
] as const;

const adminOnlyLinks = [
  ['/regras', 'Regras de alerta', SlidersHorizontal],
  ['/usuarios', 'Usuários', Users],
  ['/empresas', 'Empresas', Building2]
] as const;

const superAdminLink = ['/superadmin', 'Superadmin', Crown] as const;
const accountLink = ['/minha-conta', 'Minha conta', UserCircle] as const;

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [theme, setTheme] = useState(getTheme());
  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    setTheme(next);
  };
  const { alerts, toasts, dismiss } = useAlertWatcher(user?.companyId, user?.companyId !== undefined);

  // Superadmin sem empresa: só administra o sistema (menu Superadmin e Minha conta).
  const semEmpresa = user?.companyId === undefined;
  const links = semEmpresa
    ? [superAdminLink, accountLink]
    : [
        ...commonLinks,
        ...(user?.profile === 'admin' ? adminOnlyLinks : []),
        ...(user?.isSuperAdmin ? [superAdminLink] : []),
        accountLink
      ];

  // O número de alertas ativos aparece também no título da aba.
  useEffect(() => {
    document.title = alerts.length > 0 ? `(${alerts.length}) Silos Guard` : 'Silos Guard';
  }, [alerts.length]);

  return (
    <div className="app">
      <ToastStack toasts={toasts} onDismiss={dismiss} onOpen={() => navigate('/alertas')} />
      <aside>
        <div className="brand">
          <ShieldCheck /> <span>Silos Guard</span>
        </div>
        {user?.companyName && (
          <div className="current-company">
            <small>Empresa</small>
            {user.companyName}
          </div>
        )}
        <nav>
          {links.map(([to, label, Icon]) => (
            <NavLink key={to} to={to} end={to === '/'}>
              <Icon size={18} />
              {label}
              {to === '/alertas' && alerts.length > 0 && <span className="nav-badge">{alerts.length}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="user">
          <span className="avatar" aria-hidden="true">
            {(user?.name || 'U').trim().charAt(0).toUpperCase()}
          </span>
          <b>{user?.name || 'Usuário'}</b>
          <button
            className="theme-btn"
            onClick={toggleTheme}
            title={theme === 'dark' ? 'Tema claro' : 'Tema escuro'}
            aria-label={theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'}
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <button onClick={logout}>Sair</button>
        </div>
      </aside>
      <main>
        <header>
          <div className="header-tools">
            {!semEmpresa && <RefreshSelector />}
            <span className="online">● Sistema online</span>
          </div>
        </header>
        <Outlet />
      </main>
    </div>
  );
}
