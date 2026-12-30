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
  const { user, settings, hasAdmin, loading, connectionError, refreshSession } = useAuth();

  if (loading) {
    return <LoadingScreen />;
  }

  if (connectionError || hasAdmin === null) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ivory px-4 py-8">
        <div className="w-full max-w-md rounded-3xl border border-stonegray bg-warmwhite p-7 text-center shadow-soft">
          <h1 className="font-serif-brand mb-2 text-xl font-semibold text-charcoal">
            No pudimos conectar con el salón
          </h1>
          <p className="mb-5 text-sm leading-relaxed text-mutedgray">
            {connectionError ||
              "El servidor de Nury's Salon no responde en este momento. Verifica que MySQL y el backend estén encendidos."}
          </p>
          <button
            type="button"
            onClick={() => void refreshSession()}
            className="w-full rounded-xl bg-crimson-500 px-4 py-3 text-sm font-semibold text-white shadow-brand transition hover:bg-crimson-600"
          >
            Reintentar conexión
          </button>
        </div>
      </div>
    );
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
