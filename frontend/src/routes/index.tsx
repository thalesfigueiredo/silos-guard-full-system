import { ReactElement } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import Layout from '../components/Layout';
import Dashboard from '../pages/Dashboard';
import Sensores from '../pages/Sensores';
import Silos from '../pages/Silos';
import Dispositivos from '../pages/Dispositivos';
import Alertas from '../pages/Alertas';
import Relatorios from '../pages/Relatorios';
import Usuarios from '../pages/Usuarios';
import Empresas from '../pages/Empresas';
import Regras from '../pages/Regras';
import MinhaConta from '../pages/MinhaConta';
import Login from '../pages/Login';
import Superadmin from '../pages/Superadmin';
import TrocaSenhaObrigatoria from '../pages/TrocaSenhaObrigatoria';
import { useAuth } from '../contexts/AuthContext';

function AdminRoute({ children }: { children: ReactElement }) {
  const { user } = useAuth();
  if (user?.profile !== 'admin') return <Navigate to="/" replace />;
  return children;
}

function SuperAdminRoute({ children }: { children: ReactElement }) {
  const { user } = useAuth();
  if (!user?.isSuperAdmin) return <Navigate to="/" replace />;
  return children;
}

export default function AppRoutes() {
  const { user } = useAuth();

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  // Senha provisória (gerada pelo superadmin ou vinda do .env): só segue depois de trocar.
  if (user.mustChangePassword) return <TrocaSenhaObrigatoria />;

  // Superadmin sem empresa: só as telas de administração do sistema.
  if (user.isSuperAdmin && user.companyId === undefined) {
    return (
      <Routes>
        <Route element={<Layout />}>
          <Route path="/superadmin" element={<Superadmin />} />
          <Route path="/minha-conta" element={<MinhaConta />} />
        </Route>
        <Route path="*" element={<Navigate to="/superadmin" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/sensores" element={<Sensores />} />
        <Route path="/silos" element={<Silos />} />
        <Route path="/dispositivos" element={<Dispositivos />} />
        <Route path="/alertas" element={<Alertas />} />
        <Route path="/relatorios" element={<Relatorios />} />
        <Route path="/minha-conta" element={<MinhaConta />} />
        <Route
          path="/regras"
          element={
            <AdminRoute>
              <Regras />
            </AdminRoute>
          }
        />
        <Route
          path="/usuarios"
          element={
            <AdminRoute>
              <Usuarios />
            </AdminRoute>
          }
        />
        <Route
          path="/empresas"
          element={
            <AdminRoute>
              <Empresas />
            </AdminRoute>
          }
        />
        <Route
          path="/superadmin"
          element={
            <SuperAdminRoute>
              <Superadmin />
            </SuperAdminRoute>
          }
        />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
