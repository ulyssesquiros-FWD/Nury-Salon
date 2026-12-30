import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  Clock,
  Sparkles,
  Wallet,
  ArrowRight,
  Scissors,
  RefreshCw,
  MessageCircle,
  Plus,
  ShoppingBag,
  Bell,
} from 'lucide-react';
import api, { getApiErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatCostaRicaToday, formatCRC, formatShortDate } from '../utils/format';

interface DashboardAppointment {
  id: number;
  clientId: number;
  clientName: string;
  clientPhone: string | null;
  appointmentDate: string;
  startTime: string;
  endTime: string;
  status: string;
  estimatedTotal: number;
  services: string[];
  hasTransaction: boolean;
}

interface DashboardSummary {
  date: string;
  timezone: string;
  greeting: string;
  businessName: string;
  metrics: {
    todayAppointmentsCount: number;
    tomorrowAppointmentsCount: number;
    todayIncomeCollected: number;
    todayServicesCount: number;
    todayServicesSalesTotal: number;
    pendingReceivablesTotal: number;
    clientsWithDebtCount?: number;
    pendingRemindersCount: number;
    upcomingRemindersCount?: number;
    unreadNotificationsCount: number;
  };
  dueReminders?: Array<{
    id: number;
    transactionId: number;
    clientName: string;
    scheduledDate: string;
    triggerDayOffset: number;
    balanceDue: number;
    status: string;
  }>;
  todayAppointments: DashboardAppointment[];
  upcomingAppointments: DashboardAppointment[];
  pendingPayments: Array<{
    id: number;
    clientName: string;
    clientPhone: string | null;
    serviceDate: string;
    totalAmount: number;
    amountPaid: number;
    balanceDue: number;
    paymentStatus: string;
  }>;
}

interface AiDailySummaryResponse {
  provider: 'deepseek' | 'fallback';
  generatedAt: string;
  cached: boolean;
  summary: {
    welcomeMessage: string;
    todayHighlights: string[];
    tomorrowSummary: string;
    recommendations: string[];
  };
}

export function DashboardPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [aiData, setAiData] = useState<AiDailySummaryResponse | null>(null);
  const [aiLoading, setAiLoading] = useState(true);
  const [aiError, setAiError] = useState('');
  const aiFetchedRef = useRef(false);

  useEffect(() => {
    let active = true;
    async function loadDashboard() {
      try {
        const res = await api.get('/dashboard/summary');
        if (active) setSummary(res.data);
      } catch (err) {
        if (active) setError(getApiErrorMessage(err, 'No se pudo cargar el resumen de hoy.'));
      } finally {
        if (active) setLoading(false);
      }
    }
    loadDashboard();
    return () => {
      active = false;
    };
  }, []);

  const loadAiSummary = useCallback(async (forceRefresh = false) => {
    setAiLoading(true);
    setAiError('');
    try {
      const res = await api.get('/ai/daily-summary', {
        params: forceRefresh ? { refresh: 'true' } : undefined,
      });
      setAiData(res.data);
    } catch {
      setAiError('No se pudo actualizar el resumen de Nury AI en este momento.');
    } finally {
      setAiLoading(false);
    }
  }, []);

  useEffect(() => {
    if (aiFetchedRef.current) return;
    aiFetchedRef.current = true;
    loadAiSummary(false);
  }, [loadAiSummary]);

  const firstName = user?.fullName?.split(' ')[0] || 'Nury';

  return (
    <div className="space-y-6">
      {/* 1. Bienvenida editorial */}
      <section className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-crimson-500">
            {formatCostaRicaToday()}
          </p>
          <h1 className="font-serif-brand mt-0.5 text-[28px] font-semibold leading-tight text-charcoal sm:text-3xl">
            {summary?.greeting || '¡Bienvenida!'} {firstName}
          </h1>
        </div>
        <p className="text-xs font-medium text-mutedgray">
          Horario local: Costa Rica
        </p>
      </section>

      {error && (
        <div className="rounded-2xl border border-crimson-500/30 bg-crimson-50 px-4 py-3 text-sm text-crimson-600">
          {error}
        </div>
      )}

      {/* 2. Resumen Nury AI (asíncrono, elegante, no bloqueante) */}
      <section className="overflow-hidden rounded-3xl border border-stonegray bg-warmwhite shadow-card">
        <div className="h-1 w-full bg-gradient-to-r from-charcoal via-charcoal to-crimson-500" />
        <div className="p-5 sm:p-6">
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-charcoal text-crimson-400">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <h2 className="font-sans text-sm font-semibold text-charcoal">
                  Nury AI — Resumen del día
                </h2>
                {aiData?.generatedAt && (
                  <p className="text-[11px] text-mutedgray">
                    Actualizado a las{' '}
                    {new Date(aiData.generatedAt).toLocaleTimeString('es-CR', {
                      timeZone: 'America/Costa_Rica',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                    {aiData.provider === 'fallback' ? ' · Resumen local' : ''}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => loadAiSummary(true)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-stonegray bg-ivory px-3 py-1.5 text-xs font-medium text-charcoal transition hover:border-charcoal/30 hover:bg-stonegray/40 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${aiLoading ? 'animate-spin' : ''}`} />
                <span>Actualizar resumen</span>
              </button>
              <Link
                to="/nury-ai"
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-charcoal px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-crimson-500"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>Preguntar a Nury AI</span>
              </Link>
            </div>
          </div>

          {aiLoading ? (
            <div className="space-y-2 py-1">
              <div className="h-4 w-5/6 animate-pulse rounded-lg bg-ivory" />
              <div className="h-4 w-2/3 animate-pulse rounded-lg bg-ivory" />
            </div>
          ) : aiError ? (
            <p className="text-sm text-mutedgray">{aiError}</p>
          ) : aiData ? (
            <div className="space-y-3">
              <p className="text-[14.5px] leading-relaxed text-charcoal">
                {aiData.summary.welcomeMessage}
              </p>

              {aiData.summary.tomorrowSummary && (
                <p className="rounded-2xl border border-stonegray/70 bg-ivory px-4 py-2.5 text-xs leading-relaxed text-mutedgray">
                  <strong className="font-semibold text-charcoal">Para mañana:</strong>{' '}
                  {aiData.summary.tomorrowSummary}
                </p>
              )}

              {aiData.summary.recommendations.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {aiData.summary.recommendations.map((rec, i) => (
                    <span
                      key={i}
                      className="rounded-xl border border-stonegray bg-warmwhite px-3 py-1.5 text-xs font-medium text-charcoal"
                    >
                      {rec}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </div>
      </section>

      {/* 3 y 4. Citas de hoy y Próximas citas */}
      <section className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-3xl border border-stonegray bg-warmwhite p-5 shadow-card sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-ivory text-crimson-500">
                <Calendar className="h-4 w-4" />
              </span>
              <h2 className="font-sans text-base font-semibold text-charcoal">Citas de hoy</h2>
            </div>
            <Link
              to="/agenda"
              className="inline-flex items-center gap-1 text-xs font-semibold text-crimson-500 transition hover:text-crimson-600 hover:underline"
            >
              <span>Ver agenda</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="space-y-2.5">
              <div className="h-14 animate-pulse rounded-2xl bg-ivory" />
              <div className="h-14 animate-pulse rounded-2xl bg-ivory" />
            </div>
          ) : summary && summary.todayAppointments.length > 0 ? (
            <ul className="space-y-2.5">
              {summary.todayAppointments.map((apt) => (
                <li
                  key={apt.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-stonegray/80 bg-ivory/60 px-4 py-3 transition hover:border-charcoal/20"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-charcoal">{apt.clientName}</p>
                    <p className="truncate text-xs text-mutedgray">
                      {apt.services.join(', ') || 'Servicio programado'}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-semibold text-crimson-500">{apt.startTime}</p>
                    {!apt.hasTransaction && apt.status !== 'completed' ? (
                      <Link
                        to={`/ingresos?appointmentId=${apt.id}`}
                        className="text-xs font-semibold text-charcoal hover:text-crimson-500 hover:underline"
                      >
                        Cobrar
                      </Link>
                    ) : (
                      <p className="text-xs text-mutedgray">{formatCRC(apt.estimatedTotal)}</p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-2xl border border-dashed border-stonegray bg-ivory/50 p-6 text-center">
              <p className="text-sm text-mutedgray">No hay citas registradas para hoy todavía.</p>
              <Link
                to="/agenda?new=1"
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-crimson-500 hover:underline"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Agendar primera cita</span>
              </Link>
            </div>
          )}
        </div>

        <div className="rounded-3xl border border-stonegray bg-warmwhite p-5 shadow-card sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-ivory text-charcoal">
                <Clock className="h-4 w-4" />
              </span>
              <h2 className="font-sans text-base font-semibold text-charcoal">Próximas citas</h2>
            </div>
            <span className="rounded-full bg-ivory px-2.5 py-1 text-[11px] font-semibold text-mutedgray">
              {loading ? '...' : `${summary?.metrics.tomorrowAppointmentsCount ?? 0} mañana`}
            </span>
          </div>

          {loading ? (
            <div className="space-y-2.5">
              <div className="h-14 animate-pulse rounded-2xl bg-ivory" />
              <div className="h-14 animate-pulse rounded-2xl bg-ivory" />
            </div>
          ) : summary && summary.upcomingAppointments.length > 0 ? (
            <ul className="space-y-2.5">
              {summary.upcomingAppointments.map((apt) => (
                <li
                  key={apt.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-stonegray/70 bg-ivory/40 px-4 py-3 text-sm transition hover:border-charcoal/20"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-charcoal">{apt.clientName}</p>
                    <p className="truncate text-xs text-mutedgray">{apt.services.join(', ')}</p>
                  </div>
                  <div className="shrink-0 text-right text-xs">
                    <p className="font-semibold text-charcoal">
                      {formatShortDate(apt.appointmentDate)}
                    </p>
                    <p className="font-medium text-crimson-500">{apt.startTime}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-2xl border border-dashed border-stonegray bg-ivory/50 p-6 text-center">
              <p className="text-sm text-mutedgray">No hay citas próximas programadas todavía.</p>
            </div>
          )}
        </div>
      </section>

      {/* 5. Acciones rápidas claras y táctiles */}
      <section aria-labelledby="quick-actions-heading" className="space-y-3">
        <h2
          id="quick-actions-heading"
          className="font-sans text-xs font-semibold uppercase tracking-[0.14em] text-mutedgray"
        >
          Acciones rápidas
        </h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Link
            to="/agenda?new=1"
            className="group flex min-h-[56px] items-center gap-3 rounded-2xl bg-crimson-500 px-4 py-3.5 text-sm font-semibold text-white shadow-brand transition hover:bg-crimson-600"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/15">
              <Plus className="h-4 w-4" />
            </span>
            <span className="truncate">Agendar cita</span>
          </Link>

          <Link
            to="/ingresos?new=1"
            className="group flex min-h-[56px] items-center gap-3 rounded-2xl border border-stonegray bg-warmwhite px-4 py-3.5 text-sm font-semibold text-charcoal shadow-card transition hover:border-charcoal/35 hover:bg-ivory/60"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-ivory text-crimson-500">
              <Scissors className="h-4 w-4" />
            </span>
            <span className="truncate">Registrar servicio</span>
          </Link>

          <Link
            to="/pagos-pendientes"
            className="group flex min-h-[56px] items-center gap-3 rounded-2xl border border-stonegray bg-warmwhite px-4 py-3.5 text-sm font-semibold text-charcoal shadow-card transition hover:border-charcoal/35 hover:bg-ivory/60"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-ivory text-crimson-500">
              <Wallet className="h-4 w-4" />
            </span>
            <span className="truncate">Registrar pago</span>
          </Link>

          <Link
            to="/gastos?new=1"
            className="group flex min-h-[56px] items-center gap-3 rounded-2xl border border-stonegray bg-warmwhite px-4 py-3.5 text-sm font-semibold text-charcoal shadow-card transition hover:border-charcoal/35 hover:bg-ivory/60"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-ivory text-charcoal">
              <ShoppingBag className="h-4 w-4" />
            </span>
            <span className="truncate">Registrar gasto</span>
          </Link>
        </div>
      </section>

      {/* 6. Pagos pendientes y seguimiento rápido */}
      <section className="rounded-3xl border border-stonegray bg-warmwhite p-5 shadow-card sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-crimson-50 text-crimson-500">
              <Bell className="h-4 w-4" />
            </span>
            <h2 className="font-sans text-base font-semibold text-charcoal">
              Pagos pendientes y seguimiento
            </h2>
          </div>

          <div className="flex items-center gap-4">
            <Link
              to="/notificaciones"
              className="text-xs font-medium text-mutedgray transition hover:text-charcoal hover:underline"
            >
              Notificaciones ({summary?.metrics.unreadNotificationsCount ?? 0} nuevas)
            </Link>
            <Link
              to="/pagos-pendientes"
              className="inline-flex items-center gap-1 text-xs font-semibold text-crimson-500 transition hover:text-crimson-600 hover:underline"
            >
              <span>Gestionar</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <div className="mb-5 grid grid-cols-3 gap-3 text-center">
          <div className="rounded-2xl border border-stonegray/70 bg-ivory/70 px-3 py-3.5">
            <p className="text-[11px] font-medium text-mutedgray">Clientas con saldo</p>
            <p className="mt-0.5 text-xl font-bold text-charcoal">
              {loading ? '...' : summary?.metrics.clientsWithDebtCount ?? 0}
            </p>
          </div>
          <div className="rounded-2xl border border-stonegray/70 bg-ivory/70 px-3 py-3.5">
            <p className="text-[11px] font-medium text-mutedgray">Recordatorios hoy</p>
            <p className="mt-0.5 text-xl font-bold text-crimson-500">
              {loading ? '...' : summary?.metrics.pendingRemindersCount ?? 0}
            </p>
          </div>
          <div className="rounded-2xl border border-stonegray/70 bg-ivory/70 px-3 py-3.5">
            <p className="text-[11px] font-medium text-mutedgray">Próximos</p>
            <p className="mt-0.5 text-xl font-bold text-charcoal">
              {loading ? '...' : summary?.metrics.upcomingRemindersCount ?? 0}
            </p>
          </div>
        </div>

        {summary && summary.dueReminders && summary.dueReminders.length > 0 && (
          <ul className="mb-4 space-y-2">
            {summary.dueReminders.map((r) => (
              <li
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-crimson-500/25 bg-crimson-50 px-4 py-2.5 text-xs"
              >
                <span className="text-charcoal">
                  <strong className="font-semibold">{r.clientName}</strong> · Día{' '}
                  {r.triggerDayOffset}
                </span>
                <Link
                  to="/pagos-pendientes"
                  className="font-bold text-crimson-600 hover:underline"
                >
                  {formatCRC(r.balanceDue)} · Revisar
                </Link>
              </li>
            ))}
          </ul>
        )}

        <div className="flex items-center justify-between border-t border-stonegray/70 pt-4">
          <h3 className="font-sans text-sm font-semibold text-charcoal">
            Pagos pendientes de atención
          </h3>
          <Link
            to="/pagos-pendientes"
            className="inline-flex items-center gap-1 text-xs font-semibold text-crimson-500 hover:underline"
          >
            <span>Revisar todos</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-3">
          {loading ? (
            <div className="h-14 animate-pulse rounded-2xl bg-ivory" />
          ) : summary && summary.pendingPayments.length > 0 ? (
            <ul className="space-y-2.5">
              {summary.pendingPayments.map((tx) => (
                <li
                  key={tx.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-stonegray/80 bg-ivory/60 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-charcoal">{tx.clientName}</p>
                    <p className="text-xs text-mutedgray">
                      Servicio del {formatShortDate(tx.serviceDate)}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-bold text-crimson-600">
                      {formatCRC(tx.balanceDue)}
                    </p>
                    <p className="text-xs text-mutedgray">de {formatCRC(tx.totalAmount)}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-2xl border border-dashed border-stonegray bg-ivory/50 p-5 text-center">
              <p className="text-sm text-mutedgray">
                ¡Todo al día! No hay clientas con saldos pendientes.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* 7. Ingresos del día (indicadores limpios sin gráficos saturados) */}
      <section aria-labelledby="today-income-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2
            id="today-income-heading"
            className="font-sans text-xs font-semibold uppercase tracking-[0.14em] text-mutedgray"
          >
            Ingresos y actividad del día
          </h2>
          <Link
            to="/finanzas"
            className="inline-flex items-center gap-1 text-xs font-semibold text-charcoal hover:text-crimson-500 hover:underline"
          >
            <span>Ver reportes en Finanzas</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-stonegray bg-warmwhite p-5 shadow-card">
            <div className="mb-2 flex items-center justify-between text-mutedgray">
              <span className="text-xs font-medium">Ingresos cobrados hoy</span>
              <Wallet className="h-4 w-4 text-charcoal" />
            </div>
            <p className="text-2xl font-bold tracking-tight text-charcoal">
              {loading ? '...' : formatCRC(summary?.metrics.todayIncomeCollected)}
            </p>
          </div>

          <div className="rounded-2xl border border-stonegray bg-warmwhite p-5 shadow-card">
            <div className="mb-2 flex items-center justify-between text-mutedgray">
              <span className="text-xs font-medium">Servicios realizados hoy</span>
              <Scissors className="h-4 w-4 text-charcoal" />
            </div>
            <p className="text-2xl font-bold tracking-tight text-charcoal">
              {loading ? '...' : summary?.metrics.todayServicesCount ?? 0}
            </p>
            <p className="mt-0.5 text-xs text-mutedgray">
              {loading ? '' : formatCRC(summary?.metrics.todayServicesSalesTotal)} facturados
            </p>
          </div>

          <div className="rounded-2xl border border-stonegray bg-warmwhite p-5 shadow-card">
            <div className="mb-2 flex items-center justify-between text-mutedgray">
              <span className="text-xs font-medium">Citas hoy / mañana</span>
              <Calendar className="h-4 w-4 text-crimson-500" />
            </div>
            <p className="text-2xl font-bold tracking-tight text-charcoal">
              {loading
                ? '...'
                : `${summary?.metrics.todayAppointmentsCount ?? 0} / ${
                    summary?.metrics.tomorrowAppointmentsCount ?? 0
                  }`}
            </p>
            <p className="mt-0.5 text-xs text-mutedgray">hoy · mañana</p>
          </div>

          <div className="rounded-2xl border border-stonegray bg-warmwhite p-5 shadow-card">
            <div className="mb-2 flex items-center justify-between text-mutedgray">
              <span className="text-xs font-medium">Total por cobrar</span>
              <Clock className="h-4 w-4 text-crimson-500" />
            </div>
            <p className="text-2xl font-bold tracking-tight text-crimson-600">
              {loading ? '...' : formatCRC(summary?.metrics.pendingReceivablesTotal)}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
