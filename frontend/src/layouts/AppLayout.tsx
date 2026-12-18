import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Home,
  Calendar,
  Users,
  Scissors,
  Clock,
  Wallet,
  ShoppingBag,
  BarChart3,
  Sparkles,
  Settings,
  LogOut,
  Plus,
  Menu,
  X,
  Bell,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { BrandMark } from '../components/BrandMark';

const NAV_ITEMS = [
  { to: '/', label: 'Inicio', icon: Home, end: true },
  { to: '/agenda', label: 'Agenda', icon: Calendar },
  { to: '/clientas', label: 'Clientas', icon: Users },
  { to: '/servicios', label: 'Servicios', icon: Scissors },
  { to: '/pagos-pendientes', label: 'Pendientes', icon: Clock },
  { to: '/ingresos', label: 'Ingresos', icon: Wallet },
  { to: '/gastos', label: 'Gastos', icon: ShoppingBag },
  { to: '/finanzas', label: 'Finanzas', icon: BarChart3 },
  { to: '/notificaciones', label: 'Notificaciones', icon: Bell, showBadge: true },
  { to: '/nury-ai', label: 'Nury AI', icon: Sparkles },
  { to: '/configuracion', label: 'Ajustes', icon: Settings },
];

const MOBILE_NAV = [
  { to: '/', label: 'Inicio', icon: Home, end: true },
  { to: '/agenda', label: 'Agenda', icon: Calendar },
  { to: '/pagos-pendientes', label: 'Pendientes', icon: Clock },
  { to: '/clientas', label: 'Clientas', icon: Users },
  { to: '/configuracion', label: 'Ajustes', icon: Settings },
];

export function AppLayout() {
  const { user, settings, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    let active = true;
    api
      .get('/notifications/unread-count')
      .then((res) => {
        if (active) setUnreadCount(Number(res.data.unreadCount || 0));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [location.pathname]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-ivory text-espresso md:flex">
      {/* Barra lateral compacta para escritorio */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:border-r md:border-nude/80 md:bg-warmwhite md:px-4 md:py-6">
        <div className="mb-6 px-2">
          <BrandMark businessName={settings?.businessName || "Nury's Salon"} />
        </div>

        <nav className="flex flex-1 flex-col gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-dustyrose-100 text-dustyrose-600'
                      : 'text-taupe hover:bg-beige/70 hover:text-espresso'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="flex-1">{item.label}</span>
                {item.showBadge && unreadCount > 0 && (
                  <span className="rounded-full bg-dustyrose-500 px-2 py-0.5 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="mt-4 border-t border-nude/70 pt-4">
          <div className="mb-3 px-2">
            <p className="truncate text-sm font-semibold text-espresso">{user?.fullName}</p>
            <p className="truncate text-xs text-taupe">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-taupe transition-colors hover:bg-beige hover:text-espresso"
          >
            <LogOut className="h-4 w-4" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>

      {/* Contenido principal */}
      <div className="flex min-w-0 flex-1 flex-col pb-24 md:pb-8">
        {/* Encabezado móvil */}
        <header className="flex items-center justify-between border-b border-nude/70 bg-warmwhite px-4 py-3 md:hidden">
          <BrandMark businessName={settings?.businessName || "Nury's Salon"} />
          <div className="flex items-center gap-2">
            <NavLink
              to="/notificaciones"
              aria-label="Notificaciones"
              className="relative inline-flex items-center justify-center rounded-xl border border-nude bg-ivory p-1.5 text-espresso hover:bg-beige"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-dustyrose-500 px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </NavLink>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Abrir menú"
              className="inline-flex items-center gap-1.5 rounded-xl border border-nude bg-ivory px-3 py-1.5 text-xs font-semibold text-espresso hover:bg-beige"
            >
              {mobileMenuOpen ? <X className="h-3.5 w-3.5" /> : <Menu className="h-3.5 w-3.5" />}
              <span>Menú</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-nude px-3 py-1.5 text-xs font-medium text-taupe hover:bg-beige"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Salir</span>
            </button>
          </div>
        </header>

        {mobileMenuOpen && (
          <div className="border-b border-nude bg-warmwhite px-4 py-3 md:hidden">
            <div className="grid grid-cols-2 gap-2">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold ${
                        isActive
                          ? 'bg-dustyrose-100 text-dustyrose-600'
                          : 'bg-ivory text-espresso hover:bg-beige'
                      }`
                    }
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        )}

        {/* Barra de accesos rápidos siempre accesible */}
        <div className="border-b border-nude/60 bg-warmwhite/70 px-4 py-3 sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-taupe">
              Acciones rápidas
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => navigate('/agenda?new=1')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-dustyrose-500 px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-dustyrose-600"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Agendar cita</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/ingresos?new=1')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-nude bg-warmwhite px-3 py-2 text-xs font-semibold text-espresso transition hover:bg-beige"
              >
                <Scissors className="h-3.5 w-3.5 text-dustyrose-500" />
                <span>Registrar servicio</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/pagos-pendientes')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-nude bg-warmwhite px-3 py-2 text-xs font-semibold text-espresso transition hover:bg-beige"
              >
                <Wallet className="h-3.5 w-3.5 text-champagne-600" />
                <span>Registrar pago</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/gastos?new=1')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-nude bg-warmwhite px-3 py-2 text-xs font-semibold text-espresso transition hover:bg-beige"
              >
                <ShoppingBag className="h-3.5 w-3.5 text-taupe" />
                <span>Registrar gasto</span>
              </button>
            </div>
          </div>
        </div>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>

      {/* Navegación inferior para teléfonos */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-nude bg-warmwhite/95 px-1 py-1.5 backdrop-blur md:hidden">
        {MOBILE_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-medium ${
                  isActive ? 'text-dustyrose-600' : 'text-taupe'
                }`
              }
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
