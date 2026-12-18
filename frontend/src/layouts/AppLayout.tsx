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
  Mic,
  WifiOff,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { BrandMark } from '../components/BrandMark';
import { VoiceAssistant } from '../components/voice/VoiceAssistant';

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

export function AppLayout() {
  const { user, settings, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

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

  const salonName = settings?.businessName || "Nury's Salon";

  return (
    <div className="min-h-screen bg-ivory text-charcoal md:flex">
      {/* Barra lateral negra oficial para escritorio/tablet */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:border-r md:border-obsidian md:bg-charcoal md:px-4 md:py-6 md:text-ivory">
        <div className="mb-5 px-1">
          <BrandMark businessName={salonName} theme="dark" />
        </div>

        <button
          type="button"
          onClick={() => setVoiceOpen(true)}
          className="mb-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-crimson-500 px-3.5 py-2.5 text-sm font-semibold text-white shadow-brand transition hover:bg-crimson-600"
        >
          <Mic className="h-4 w-4" />
          <span>Hablar con Nury AI</span>
        </button>

        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto">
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
                      ? 'bg-crimson-500 text-white shadow-sm'
                      : 'text-stonegray hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="flex-1">{item.label}</span>
                {item.showBadge && unreadCount > 0 && (
                  <span className="rounded-full bg-crimson-500 px-2 py-0.5 text-[10px] font-bold text-white ring-1 ring-white/25">
                    {unreadCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="mt-4 border-t border-white/10 pt-4">
          <div className="mb-3 px-2">
            <p className="truncate text-sm font-semibold text-ivory">{user?.fullName}</p>
            <p className="truncate text-xs text-mutedgray">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-stonegray transition-colors hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>

      {/* Contenido principal */}
      <div className="flex min-w-0 flex-1 flex-col pb-24 md:pb-10">
        {/* Encabezado móvil Black & Red */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-crimson-500/35 bg-charcoal px-4 py-3 text-ivory md:hidden">
          <BrandMark businessName={salonName} theme="dark" />
          <div className="flex items-center gap-2">
            <NavLink
              to="/notificaciones"
              aria-label="Notificaciones"
              className="relative inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-white/15 bg-obsidian p-2 text-ivory hover:bg-white/10"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-crimson-500 px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </NavLink>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Abrir menú"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-obsidian px-3 py-1.5 text-xs font-semibold text-ivory hover:bg-white/10"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              <span>Menú</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Cerrar sesión"
              className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-white/15 px-2.5 py-1.5 text-xs font-medium text-stonegray hover:bg-crimson-600 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden xs:inline">Salir</span>
            </button>
          </div>
        </header>

        {mobileMenuOpen && (
          <div className="border-b border-stonegray bg-charcoal px-4 py-3 text-ivory md:hidden">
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
                      `flex min-h-[44px] items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold ${
                        isActive
                          ? 'bg-crimson-500 text-white'
                          : 'bg-obsidian text-stonegray hover:text-white'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        )}

        {/* Aviso seguro si no hay conexión */}
        {!isOnline && (
          <div className="flex items-center justify-center gap-2 border-b border-crimson-500/30 bg-crimson-50 px-4 py-2 text-xs font-medium text-crimson-600">
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>
              Sin conexión a internet. Las operaciones financieras requieren conexión con el servidor.
            </span>
          </div>
        )}

        {/* Barra de accesos rápidos siempre accesible y optimizada para móvil */}
        <div className="border-b border-stonegray bg-warmwhite px-4 py-3 sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-6xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-mutedgray">
              Acciones rápidas
            </span>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              <button
                type="button"
                onClick={() => navigate('/agenda?new=1')}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-crimson-500 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-crimson-600"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" />
                <span>Agendar cita</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/ingresos?new=1')}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-stonegray bg-ivory px-3.5 py-2 text-xs font-semibold text-charcoal transition hover:border-charcoal"
              >
                <Scissors className="h-3.5 w-3.5 shrink-0 text-crimson-500" />
                <span>Registrar servicio</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/pagos-pendientes')}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-stonegray bg-ivory px-3.5 py-2 text-xs font-semibold text-charcoal transition hover:border-charcoal"
              >
                <Wallet className="h-3.5 w-3.5 shrink-0 text-crimson-500" />
                <span>Registrar pago</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/gastos?new=1')}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-stonegray bg-ivory px-3.5 py-2 text-xs font-semibold text-charcoal transition hover:border-charcoal"
              >
                <ShoppingBag className="h-3.5 w-3.5 shrink-0 text-charcoal" />
                <span>Registrar gasto</span>
              </button>
            </div>
          </div>
        </div>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>

      {/* Botón flotante de voz para escritorio/tablet */}
      <button
        type="button"
        onClick={() => setVoiceOpen(true)}
        aria-label="Abrir asistente de voz Nury AI"
        className="fixed bottom-6 right-6 z-40 hidden items-center gap-2.5 rounded-full border border-crimson-500/60 bg-obsidian px-4 py-3 text-sm font-semibold text-ivory shadow-brand transition hover:bg-crimson-500 md:inline-flex"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-crimson-500 text-white">
          <Mic className="h-4 w-4" />
        </span>
        <span>Nury Voz</span>
      </button>

      {/* Navegación inferior Mobile-First con botón central de Nury AI Voz */}
      <nav
        aria-label="Navegación móvil"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 items-end border-t border-crimson-500/30 bg-charcoal/95 px-1 pb-2 pt-1.5 text-stonegray backdrop-blur md:hidden"
      >
        <NavLink
          to="/"
          end
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-1 rounded-xl py-1 text-[11px] font-medium ${
              isActive ? 'text-white' : 'text-stonegray/80'
            }`
          }
        >
          <Home className="h-4 w-4" />
          <span>Inicio</span>
        </NavLink>

        <NavLink
          to="/agenda"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-1 rounded-xl py-1 text-[11px] font-medium ${
              isActive ? 'text-white' : 'text-stonegray/80'
            }`
          }
        >
          <Calendar className="h-4 w-4" />
          <span>Agenda</span>
        </NavLink>

        {/* Botón central elevado de Nury AI Voz */}
        <div className="flex flex-col items-center justify-center">
          <button
            type="button"
            onClick={() => setVoiceOpen(true)}
            aria-label="Asistente de voz Nury AI"
            className={`relative -mt-6 flex h-14 w-14 items-center justify-center rounded-full text-white shadow-brand ring-4 ring-ivory transition active:scale-95 ${
              voiceOpen ? 'bg-obsidian ring-crimson-500' : 'bg-crimson-500 hover:bg-crimson-600'
            }`}
          >
            <Mic className="h-6 w-6" />
          </button>
          <span className="mt-0.5 text-[10px] font-semibold text-crimson-400">Nury Voz</span>
        </div>

        <NavLink
          to="/clientas"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-1 rounded-xl py-1 text-[11px] font-medium ${
              isActive ? 'text-white' : 'text-stonegray/80'
            }`
          }
        >
          <Users className="h-4 w-4" />
          <span>Clientas</span>
        </NavLink>

        <NavLink
          to="/finanzas"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-1 rounded-xl py-1 text-[11px] font-medium ${
              isActive ? 'text-white' : 'text-stonegray/80'
            }`
          }
        >
          <BarChart3 className="h-4 w-4" />
          <span>Finanzas</span>
        </NavLink>
      </nav>

      {/* Modal rápido de Nury AI Voice accesible desde cualquier pantalla */}
      {voiceOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Asistente de voz Nury AI"
          className="fixed inset-0 z-50 flex items-end justify-center bg-obsidian/70 p-3 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl">
            <VoiceAssistant onClose={() => setVoiceOpen(false)} />
          </div>
        </div>
      )}
    </div>
  );
}
