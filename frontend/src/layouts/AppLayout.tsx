import { useEffect, useMemo, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Home,
  Calendar,
  Users,
  Scissors,
  Clock,
  Wallet,
  ShoppingBag,
  Truck,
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
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { BrandMark } from '../components/BrandMark';
import { VoiceAssistant } from '../components/voice/VoiceAssistant';
import logoSquare from '../assets/brand/logo-square.png';

interface NavItem {
  id: string;
  to: string;
  label: string;
  icon: typeof Home;
  match: (pathname: string, search: string) => boolean;
  showBadge?: boolean;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Principal',
    items: [
      {
        id: 'inicio',
        to: '/',
        label: 'Inicio',
        icon: Home,
        match: (p) => p === '/',
      },
      {
        id: 'agenda',
        to: '/agenda',
        label: 'Agenda',
        icon: Calendar,
        match: (p) => p.startsWith('/agenda'),
      },
    ],
  },
  {
    label: 'Clientas',
    items: [
      {
        id: 'clientas',
        to: '/clientas',
        label: 'Clientas',
        icon: Users,
        match: (p) => p.startsWith('/clientas'),
      },
      {
        id: 'servicios',
        to: '/servicios',
        label: 'Servicios',
        icon: Scissors,
        match: (p) => p.startsWith('/servicios'),
      },
    ],
  },
  {
    label: 'Administración',
    items: [
      {
        id: 'ingresos',
        to: '/ingresos',
        label: 'Ingresos',
        icon: Wallet,
        match: (p) => p.startsWith('/ingresos'),
      },
      {
        id: 'pagos-pendientes',
        to: '/pagos-pendientes',
        label: 'Pagos pendientes',
        icon: Clock,
        match: (p) => p.startsWith('/pagos-pendientes'),
      },
      {
        id: 'gastos',
        to: '/gastos',
        label: 'Gastos',
        icon: ShoppingBag,
        match: (p, s) => p.startsWith('/gastos') && !s.includes('tab=suppliers'),
      },
      {
        id: 'proveedores',
        to: '/gastos?tab=suppliers',
        label: 'Proveedores',
        icon: Truck,
        match: (p, s) => p.startsWith('/gastos') && s.includes('tab=suppliers'),
      },
    ],
  },
  {
    label: 'Análisis',
    items: [
      {
        id: 'finanzas',
        to: '/finanzas',
        label: 'Finanzas',
        icon: BarChart3,
        match: (p) => p.startsWith('/finanzas'),
      },
      {
        id: 'nury-ai',
        to: '/nury-ai',
        label: 'Nury AI',
        icon: Sparkles,
        match: (p) => p.startsWith('/nury-ai'),
      },
    ],
  },
  {
    label: 'Sistema',
    items: [
      {
        id: 'notificaciones',
        to: '/notificaciones',
        label: 'Notificaciones',
        icon: Bell,
        match: (p) => p.startsWith('/notificaciones'),
        showBadge: true,
      },
      {
        id: 'configuracion',
        to: '/configuracion',
        label: 'Configuración',
        icon: Settings,
        match: (p) => p.startsWith('/configuracion'),
      },
    ],
  },
];

const SIDEBAR_STORAGE_KEY = 'nurys_sidebar_collapsed';

export function AppLayout() {
  const { user, settings, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignorar si almacenamiento no está disponible
      }
      return next;
    });
  };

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
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [drawerOpen]);

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname, location.search]);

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

  const activeMeta = useMemo(() => {
    for (const group of NAV_GROUPS) {
      for (const item of group.items) {
        if (item.match(location.pathname, location.search)) {
          return { group: group.label, label: item.label };
        }
      }
    }
    return { group: 'Principal', label: 'Inicio' };
  }, [location.pathname, location.search]);

  const handleLogout = async () => {
    setDrawerOpen(false);
    await logout();
    navigate('/login');
  };

  const salonName = settings?.businessName || "Nury's Salon";

  const renderGroupLinks = (
    group: NavGroup,
    opts: { collapsed?: boolean; mobile?: boolean; onSelect?: () => void } = {}
  ) => {
    const collapsed = Boolean(opts.collapsed);
    const mobile = Boolean(opts.mobile);

    return (
      <div key={group.label} className={mobile ? 'space-y-0.5' : 'space-y-0.5'}>
        {!collapsed ? (
          <p className="px-3 pb-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/40">
            {group.label}
          </p>
        ) : (
          <div className="mx-auto my-1.5 h-px w-7 bg-white/10" aria-hidden="true" />
        )}

        <ul className="space-y-0.5">
          {group.items.map((item) => {
            const Icon = item.icon;
            const active = item.match(location.pathname, location.search);

            return (
              <li key={item.id}>
                <Link
                  to={item.to}
                  onClick={opts.onSelect}
                  aria-label={collapsed ? item.label : undefined}
                  aria-current={active ? 'page' : undefined}
                  title={collapsed ? item.label : undefined}
                  className={`group relative flex items-center rounded-xl transition-colors duration-150 ${
                    collapsed
                      ? 'mx-auto h-9 w-9 justify-center'
                      : mobile
                        ? 'min-h-[38px] gap-3 px-3 py-1.5 text-[13.5px]'
                        : 'min-h-[30px] gap-2.5 px-3 py-1 text-[13px]'
                  } ${
                    active
                      ? 'bg-white/[0.09] font-semibold text-white'
                      : 'font-medium text-white/70 hover:bg-white/[0.05] hover:text-white'
                  }`}
                >
                  {/* Indicador activo lateral discreto en rojo oficial */}
                  {active && (
                    <span
                      aria-hidden="true"
                      className={`absolute top-1/2 -translate-y-1/2 rounded-full bg-crimson-500 ${
                        collapsed ? '-left-[14px] h-5 w-[3px]' : 'left-0 h-5 w-[3px]'
                      }`}
                    />
                  )}

                  <Icon
                    className={`h-[18px] w-[18px] shrink-0 transition-colors ${
                      active ? 'text-crimson-400' : 'text-white/55 group-hover:text-white'
                    }`}
                  />

                  {!collapsed && <span className="flex-1 truncate">{item.label}</span>}

                  {!collapsed && item.showBadge && unreadCount > 0 && (
                    <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-crimson-500 px-1.5 text-[10px] font-bold text-white">
                      {unreadCount}
                    </span>
                  )}

                  {collapsed && item.showBadge && unreadCount > 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-crimson-500 ring-2 ring-charcoal"
                    />
                  )}

                  {/* Tooltip flotante cuando el sidebar está contraído */}
                  {collapsed && (
                    <span
                      role="tooltip"
                      className="pointer-events-none invisible absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-lg border border-white/15 bg-obsidian px-2.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-soft transition-all duration-150 group-hover:visible group-hover:opacity-100 group-focus-visible:visible group-focus-visible:opacity-100"
                    >
                      {item.label}
                      {item.showBadge && unreadCount > 0 ? ` (${unreadCount})` : ''}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-ivory text-charcoal md:flex">
      {/* Barra lateral fija de escritorio (#101010) con modo contraíble y tooltips */}
      <aside
        aria-label="Navegación principal"
        className={`relative hidden shrink-0 flex-col border-r border-white/[0.06] bg-charcoal text-white transition-[width] duration-200 ease-out md:sticky md:top-0 md:flex md:h-screen ${
          sidebarCollapsed ? 'md:w-[76px]' : 'md:w-[256px]'
        }`}
      >
        {/* Cabecera de marca */}
        <div
          className={`flex h-[60px] shrink-0 items-center border-b border-white/[0.08] ${
            sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          {sidebarCollapsed ? (
            <Link
              to="/"
              aria-label={salonName}
              title={salonName}
              className="group relative flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-obsidian p-0.5 ring-1 ring-crimson-500/45 transition hover:ring-crimson-500"
            >
              <img
                src={logoSquare}
                alt={salonName}
                className="h-full w-full rounded-[10px] object-contain"
              />
            </Link>
          ) : (
            <Link to="/" className="min-w-0 flex-1 focus-visible:rounded-xl">
              <BrandMark businessName={salonName} theme="dark" />
            </Link>
          )}
        </div>

        {/* Botón sutil para contraer / expandir */}
        <div
          className={`flex shrink-0 border-b border-white/[0.06] py-2.5 ${
            sidebarCollapsed ? 'flex-col items-center gap-2 px-2' : 'items-center gap-2 px-3'
          }`}
        >
          <button
            type="button"
            onClick={() => setVoiceOpen(true)}
            aria-label="Hablar con Nury AI"
            title={sidebarCollapsed ? 'Hablar con Nury AI' : undefined}
            className={`group relative flex items-center justify-center rounded-xl border border-crimson-500/50 bg-obsidian text-white transition hover:border-crimson-500 hover:bg-crimson-500 ${
              sidebarCollapsed ? 'h-10 w-10' : 'h-9 flex-1 gap-2 px-3 text-xs font-semibold'
            }`}
          >
            <Mic className="h-4 w-4 shrink-0 text-crimson-400 transition group-hover:text-white" />
            {!sidebarCollapsed && <span className="truncate">Nury AI Voz</span>}
            {sidebarCollapsed && (
              <span
                role="tooltip"
                className="pointer-events-none invisible absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-lg border border-white/15 bg-obsidian px-2.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-soft transition-all duration-150 group-hover:visible group-hover:opacity-100"
              >
                Hablar con Nury AI
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={sidebarCollapsed ? 'Expandir menú lateral' : 'Contraer menú lateral'}
            aria-expanded={!sidebarCollapsed}
            title={sidebarCollapsed ? 'Expandir menú' : 'Contraer menú'}
            className="group relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 text-white/60 transition hover:bg-white/[0.07] hover:text-white"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
            {sidebarCollapsed && (
              <span
                role="tooltip"
                className="pointer-events-none invisible absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-lg border border-white/15 bg-obsidian px-2.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-soft transition-all duration-150 group-hover:visible group-hover:opacity-100"
              >
                Expandir menú
              </span>
            )}
          </button>
        </div>

        {/* Enlaces agrupados (sin overflow-x clipping cuando está contraído para mostrar tooltips) */}
        <nav
          className={`flex-1 py-2 ${
            sidebarCollapsed
              ? 'space-y-1 overflow-visible px-2'
              : 'sidebar-scroll space-y-1.5 overflow-y-auto px-3'
          }`}
        >
          {NAV_GROUPS.map((group, idx) => (
            <div key={group.label}>
              {idx > 0 && !sidebarCollapsed && (
                <div className="mb-1.5 h-px bg-white/[0.06]" aria-hidden="true" />
              )}
              {renderGroupLinks(group, { collapsed: sidebarCollapsed })}
            </div>
          ))}
        </nav>

        {/* Perfil y cierre de sesión */}
        <div
          className={`shrink-0 border-t border-white/[0.08] py-2.5 ${
            sidebarCollapsed ? 'px-2' : 'px-3'
          }`}
        >
          {!sidebarCollapsed && (
            <div className="mb-1.5 rounded-xl bg-white/[0.04] px-3 py-1.5">
              <p className="truncate text-xs font-semibold text-white">{user?.fullName}</p>
              <p className="truncate text-[11px] text-white/50">{user?.email}</p>
            </div>
          )}

          <button
            type="button"
            onClick={handleLogout}
            aria-label="Cerrar sesión"
            title={sidebarCollapsed ? 'Cerrar sesión' : undefined}
            className={`group relative flex items-center rounded-xl text-white/65 transition hover:bg-white/[0.06] hover:text-white ${
              sidebarCollapsed
                ? 'mx-auto h-10 w-10 justify-center'
                : 'min-h-[38px] w-full gap-2.5 px-3 py-2 text-xs font-medium'
            }`}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!sidebarCollapsed && <span>Cerrar sesión</span>}
            {sidebarCollapsed && (
              <span
                role="tooltip"
                className="pointer-events-none invisible absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-lg border border-white/15 bg-obsidian px-2.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-soft transition-all duration-150 group-hover:visible group-hover:opacity-100"
              >
                Cerrar sesión
              </span>
            )}
          </button>
        </div>
      </aside>

      {/* Contenedor principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Encabezado móvil minimalista (#101010) con soporte safe-area */}
        <header className="sticky top-0 z-30 border-b border-white/10 bg-charcoal pt-[env(safe-area-inset-top)] text-white md:hidden">
          <div className="flex h-16 items-center justify-between gap-3 px-3.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Abrir menú de navegación"
                aria-expanded={drawerOpen}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-obsidian text-white transition hover:bg-white/10"
              >
                <Menu className="h-5 w-5" />
              </button>

              <Link to="/" className="min-w-0">
                <BrandMark businessName={salonName} theme="dark" />
              </Link>
            </div>

            <Link
              to="/notificaciones"
              aria-label="Notificaciones"
              className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-obsidian text-white transition hover:bg-white/10"
            >
              <Bell className="h-[18px] w-[18px]" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-crimson-500 px-1 text-[10px] font-bold text-white ring-2 ring-charcoal">
                  {unreadCount}
                </span>
              )}
            </Link>
          </div>
        </header>

        {/* Encabezado contextual de escritorio: limpio, claro y sin saturar */}
        <header className="sticky top-0 z-20 hidden h-16 items-center justify-between border-b border-stonegray bg-warmwhite/90 px-6 backdrop-blur-sm md:flex lg:px-8">
          <div className="flex min-w-0 items-center gap-2 text-xs">
            <span className="font-medium uppercase tracking-[0.12em] text-mutedgray">
              {activeMeta.group}
            </span>
            <span className="text-stonegray" aria-hidden="true">
              /
            </span>
            <span className="truncate font-semibold text-charcoal">{activeMeta.label}</span>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              to="/notificaciones"
              aria-label="Centro de notificaciones"
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-stonegray bg-ivory/70 text-charcoal transition hover:border-charcoal/40 hover:bg-ivory"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-crimson-500 px-1 text-[10px] font-bold text-white ring-2 ring-warmwhite">
                  {unreadCount}
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={() => navigate('/agenda?new=1')}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-crimson-500 px-3.5 text-xs font-semibold text-white shadow-sm transition hover:bg-crimson-600"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Agendar cita</span>
            </button>
          </div>
        </header>

        {/* Aviso seguro cuando no hay conexión */}
        {!isOnline && (
          <div className="flex items-center justify-center gap-2 border-b border-crimson-500/30 bg-crimson-50 px-4 py-2 text-xs font-medium text-crimson-600">
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>
              Sin conexión a internet. Las operaciones financieras requieren conexión con el servidor.
            </span>
          </div>
        )}

        {/* Contenido principal con espacio inferior seguro para la barra móvil */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-5 sm:px-6 md:pb-12 md:pt-7 lg:px-8">
          <Outlet />
        </main>
      </div>

      {/* Drawer lateral móvil (#101010) con animación suave y áreas seguras */}
      <div
        aria-hidden={!drawerOpen}
        className={`fixed inset-0 z-50 md:hidden ${drawerOpen ? 'pointer-events-auto' : 'pointer-events-none'}`}
      >
        {/* Fondo oscuro que cierra al tocar fuera */}
        <div
          onClick={() => setDrawerOpen(false)}
          className={`absolute inset-0 bg-obsidian/65 backdrop-blur-[2px] transition-opacity duration-300 ${
            drawerOpen ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {/* Panel deslizable desde la izquierda */}
        <aside
          role="dialog"
          aria-modal={drawerOpen}
          aria-label="Menú del salón"
          className={`absolute inset-y-0 left-0 flex w-[min(86vw,304px)] flex-col bg-charcoal pl-[env(safe-area-inset-left)] text-white shadow-drawer transition-transform duration-300 ease-out ${
            drawerOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="flex items-center justify-between border-b border-white/[0.08] px-4 pb-4 pt-[max(1rem,env(safe-area-inset-top))]">
            <Link to="/" onClick={() => setDrawerOpen(false)} className="min-w-0">
              <BrandMark businessName={salonName} theme="dark" />
            </Link>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Cerrar menú"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-obsidian text-white/80 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="border-b border-white/[0.06] px-4 py-3">
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                setVoiceOpen(true);
              }}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-crimson-500/60 bg-obsidian px-4 text-sm font-semibold text-white transition hover:bg-crimson-500"
            >
              <Mic className="h-4 w-4 text-crimson-400" />
              <span>Hablar con Nury AI</span>
            </button>
          </div>

          <nav className="sidebar-scroll flex-1 space-y-2.5 overflow-y-auto px-3 py-3">
            {NAV_GROUPS.map((group, idx) => (
              <div key={group.label}>
                {idx > 0 && <div className="mb-2 h-px bg-white/[0.06]" aria-hidden="true" />}
                {renderGroupLinks(group, { mobile: true, onSelect: () => setDrawerOpen(false) })}
              </div>
            ))}
          </nav>

          <div className="border-t border-white/[0.08] px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
            <div className="mb-2.5 rounded-xl bg-white/[0.04] px-3 py-2">
              <p className="truncate text-xs font-semibold text-white">{user?.fullName}</p>
              <p className="truncate text-[11px] text-white/50">{user?.email}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-obsidian px-3 text-sm font-medium text-white/80 transition hover:bg-crimson-600 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
              <span>Cerrar sesión</span>
            </button>
          </div>
        </aside>
      </div>

      {/* Navegación inferior móvil (#101010): Inicio | Agenda | Nury Voz | Clientas | Finanzas */}
      <nav
        aria-label="Navegación móvil"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-charcoal/95 pb-[max(0.45rem,env(safe-area-inset-bottom))] pt-1.5 text-white/65 backdrop-blur-md md:hidden"
      >
        <div className="grid grid-cols-5 items-end px-1">
          <Link
            to="/"
            className={`flex flex-col items-center justify-center gap-1 rounded-xl py-1 text-[11px] transition ${
              location.pathname === '/' ? 'font-semibold text-white' : 'font-medium text-white/60'
            }`}
          >
            <Home
              className={`h-[18px] w-[18px] ${
                location.pathname === '/' ? 'text-crimson-400' : ''
              }`}
            />
            <span>Inicio</span>
          </Link>

          <Link
            to="/agenda"
            className={`flex flex-col items-center justify-center gap-1 rounded-xl py-1 text-[11px] transition ${
              location.pathname.startsWith('/agenda')
                ? 'font-semibold text-white'
                : 'font-medium text-white/60'
            }`}
          >
            <Calendar
              className={`h-[18px] w-[18px] ${
                location.pathname.startsWith('/agenda') ? 'text-crimson-400' : ''
              }`}
            />
            <span>Agenda</span>
          </Link>

          {/* Botón central discreto pero reconocible de Nury Voz */}
          <div className="flex flex-col items-center justify-center">
            <button
              type="button"
              onClick={() => setVoiceOpen(true)}
              aria-label="Asistente de voz Nury AI"
              className={`-mt-3 flex h-11 w-11 items-center justify-center rounded-full text-white shadow-brand ring-2 transition active:scale-95 ${
                voiceOpen
                  ? 'bg-obsidian ring-crimson-500'
                  : 'bg-crimson-500 ring-charcoal hover:bg-crimson-600'
              }`}
            >
              <Mic className="h-5 w-5" />
            </button>
            <span className="mt-0.5 text-[10px] font-semibold tracking-tight text-white/90">
              Nury Voz
            </span>
          </div>

          <Link
            to="/clientas"
            className={`flex flex-col items-center justify-center gap-1 rounded-xl py-1 text-[11px] transition ${
              location.pathname.startsWith('/clientas')
                ? 'font-semibold text-white'
                : 'font-medium text-white/60'
            }`}
          >
            <Users
              className={`h-[18px] w-[18px] ${
                location.pathname.startsWith('/clientas') ? 'text-crimson-400' : ''
              }`}
            />
            <span>Clientas</span>
          </Link>

          <Link
            to="/finanzas"
            className={`flex flex-col items-center justify-center gap-1 rounded-xl py-1 text-[11px] transition ${
              location.pathname.startsWith('/finanzas')
                ? 'font-semibold text-white'
                : 'font-medium text-white/60'
            }`}
          >
            <BarChart3
              className={`h-[18px] w-[18px] ${
                location.pathname.startsWith('/finanzas') ? 'text-crimson-400' : ''
              }`}
            />
            <span>Finanzas</span>
          </Link>
        </div>
      </nav>

      {/* Modal rápido de Nury AI Voice accesible desde toda la plataforma */}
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
