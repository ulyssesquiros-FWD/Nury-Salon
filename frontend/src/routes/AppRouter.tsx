import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { LoadingScreen } from '../components/LoadingScreen';
import { AppLayout } from '../layouts/AppLayout';
import { SetupAdminPage } from '../pages/SetupAdminPage';
import { LoginPage } from '../pages/LoginPage';
import { OnboardingPage } from '../pages/OnboardingPage';
import { DashboardPage } from '../pages/DashboardPage';
import { SettingsPage } from '../pages/SettingsPage';
import { ClientsPage } from '../pages/ClientsPage';
import { ServicesPage } from '../pages/ServicesPage';
import { AgendaPage } from '../pages/AgendaPage';
import { TransactionsPage } from '../pages/TransactionsPage';
import { PendingPaymentsPage } from '../pages/PendingPaymentsPage';
import { ExpensesPage } from '../pages/ExpensesPage';
import { FinancePage } from '../pages/FinancePage';
import { NuryAiPage } from '../pages/NuryAiPage';
import { NotificationsPage } from '../pages/NotificationsPage';

export function AppRouter() {
  const { user, settings, hasAdmin, loading } = useAuth();

  if (loading || hasAdmin === null) {
    return <LoadingScreen />;
  }

  if (!hasAdmin) {
    return (
      <BrowserRouter>
        <Routes>
          <Route path="/configurar-cuenta" element={<SetupAdminPage />} />
          <Route path="*" element={<Navigate to="/configurar-cuenta" replace />} />
        </Routes>
      </BrowserRouter>
    );
  }

  if (!user) {
    return (
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/configuracion-inicial" element={<OnboardingPage />} />
        <Route
          path="/"
          element={
            settings && !settings.onboardingCompleted ? (
              <Navigate to="/configuracion-inicial" replace />
            ) : (
              <AppLayout />
            )
          }
        >
          <Route index element={<DashboardPage />} />
          <Route path="agenda" element={<AgendaPage />} />
          <Route path="clientas" element={<ClientsPage />} />
          <Route path="servicios" element={<ServicesPage />} />
          <Route path="ingresos" element={<TransactionsPage />} />
          <Route path="pagos-pendientes" element={<PendingPaymentsPage />} />
          <Route path="gastos" element={<ExpensesPage />} />
          <Route path="finanzas" element={<FinancePage />} />
          <Route path="notificaciones" element={<NotificationsPage />} />
          <Route path="nury-ai" element={<NuryAiPage />} />
          <Route path="configuracion" element={<SettingsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
