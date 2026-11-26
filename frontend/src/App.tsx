import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { RefreshProvider } from './contexts/RefreshContext';
import { ConfirmProvider } from './contexts/ConfirmContext';
import AppRoutes from './routes';
import './theme/global.css';

export default function App() {
  return (
    <AuthProvider>
      <RefreshProvider>
        <ConfirmProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </ConfirmProvider>
      </RefreshProvider>
    </AuthProvider>
  );
}
