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
      {/* Saludo personalizado y fecha */}
      <section className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-dustyrose-500">
            {formatCostaRicaToday()}
          </p>
          <h1 className="font-serif-brand text-2xl font-semibold text-espresso sm:text-3xl">
            {summary?.greeting || '¡Bienvenida!'} {firstName}
          </h1>
        </div>
        <p className="text-xs text-taupe">Horario local: Costa Rica</p>
      </section>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Tarjeta elegante de Nury AI (carga asíncrona sin bloquear el Dashboard) */}
      <section className="rounded-3xl border border-champagne-400/50 bg-warmwhite p-5 shadow-soft sm:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-champagne-100 text-champagne-600">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-sans text-sm font-semibold text-espresso">
                Nury AI — Tu asistente del salón
              </h2>
              {aiData?.generatedAt && (
                <p className="text-[11px] text-taupe">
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

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={aiLoading}
              onClick={() => loadAiSummary(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-nude bg-ivory px-3 py-1.5 text-xs font-medium text-espresso transition hover:bg-beige disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${aiLoading ? 'animate-spin' : ''}`} />
              <span>Actualizar resumen</span>
            </button>
            <Link
              to="/nury-ai"
              className="inline-flex items-center gap-1.5 rounded-xl bg-dustyrose-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-dustyrose-600"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>Preguntar a Nury AI</span>
            </Link>
          </div>
        </div>

        {aiLoading ? (
          <div className="space-y-2 py-1">
            <div className="h-4 w-5/6 animate-pulse rounded-lg bg-beige/70" />
            <div className="h-4 w-2/3 animate-pulse rounded-lg bg-beige/60" />
          </div>
        ) : aiError ? (
          <p className="text-sm text-taupe">{aiError}</p>
        ) : aiData ? (
          <div className="space-y-3">
            <p className="text-sm leading-relaxed text-espresso">
              {aiData.summary.welcomeMessage}
            </p>

            {aiData.summary.tomorrowSummary && (
              <p className="rounded-2xl bg-ivory px-3.5 py-2.5 text-xs text-taupe">
                <strong className="text-espresso">Para mañana:</strong>{' '}
                {aiData.summary.tomorrowSummary}
              </p>
            )}

            {aiData.summary.recommendations.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {aiData.summary.recommendations.map((rec, i) => (
                  <span
                    key={i}
                    className="rounded-xl border border-champagne-400/40 bg-champagne-100/50 px-3 py-1.5 text-xs text-espresso"
                  >
                    {rec}
                  </span>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </section>

      {/* Indicadores esenciales del día */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-nude bg-warmwhite p-5 shadow-soft">
          <div className="mb-2 flex items-center justify-between text-taupe">
            <span className="text-xs font-medium">Ingresos cobrados hoy</span>
            <Wallet className="h-4 w-4 text-emerald-700" />
          </div>
          <p className="text-2xl font-bold text-espresso">
            {loading ? '...' : formatCRC(summary?.metrics.todayIncomeCollected)}
          </p>
        </div>

        <div className="rounded-2xl border border-nude bg-warmwhite p-5 shadow-soft">
          <div className="mb-2 flex items-center justify-between text-taupe">
            <span className="text-xs font-medium">Servicios realizados hoy</span>
            <Scissors className="h-4 w-4 text-champagne-600" />
          </div>
          <p className="text-2xl font-bold text-espresso">
            {loading
              ? '...'
              : `${summary?.metrics.todayServicesCount ?? 0} (${formatCRC(
                  summary?.metrics.todayServicesSalesTotal
                )})`}
          </p>
        </div>

        <div className="rounded-2xl border border-nude bg-warmwhite p-5 shadow-soft">
          <div className="mb-2 flex items-center justify-between text-taupe">
            <span className="text-xs font-medium">Citas hoy / mañana</span>
            <Calendar className="h-4 w-4 text-dustyrose-500" />
          </div>
          <p className="text-2xl font-bold text-espresso">
            {loading
              ? '...'
              : `${summary?.metrics.todayAppointmentsCount ?? 0} hoy · ${
                  summary?.metrics.tomorrowAppointmentsCount ?? 0
                } mañana`}
          </p>
        </div>

        <div className="rounded-2xl border border-nude bg-warmwhite p-5 shadow-soft">
          <div className="mb-2 flex items-center justify-between text-taupe">
            <span className="text-xs font-medium">Pagos pendientes</span>
            <Clock className="h-4 w-4 text-dustyrose-500" />
          </div>
          <p className="text-2xl font-bold text-dustyrose-600">
            {loading ? '...' : formatCRC(summary?.metrics.pendingReceivablesTotal)}
          </p>
        </div>
      </section>

      {/* Citas de hoy, próximas citas y pagos pendientes */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <div className="rounded-3xl border border-nude bg-warmwhite p-5 shadow-soft sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-sans text-base font-semibold text-espresso">Citas de hoy</h2>
              <Link
                to="/agenda"
                className="inline-flex items-center gap-1 text-xs font-semibold text-dustyrose-600 hover:underline"
              >
                <span>Ver agenda</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {loading ? (
              <div className="space-y-2">
                <div className="h-12 animate-pulse rounded-xl bg-beige/60" />
              </div>
            ) : summary && summary.todayAppointments.length > 0 ? (
              <ul className="space-y-3">
                {summary.todayAppointments.map((apt) => (
                  <li
                    key={apt.id}
                    className="flex items-center justify-between rounded-2xl border border-nude/70 bg-ivory/60 px-4 py-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-espresso">{apt.clientName}</p>
                      <p className="text-xs text-taupe">
                        {apt.services.join(', ') || 'Servicio programado'}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold text-dustyrose-600">{apt.startTime}</p>
                      {!apt.hasTransaction && apt.status !== 'completed' ? (
                        <Link
                          to={`/ingresos?appointmentId=${apt.id}`}
                          className="text-xs font-semibold text-espresso hover:underline"
                        >
                          Cobrar
                        </Link>
                      ) : (
                        <p className="text-xs text-taupe">{formatCRC(apt.estimatedTotal)}</p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="rounded-2xl bg-beige/50 p-5 text-center">
                <p className="text-sm text-taupe">No hay citas registradas para hoy todavía.</p>
              </div>
            )}
          </div>

          <div className="rounded-3xl border border-nude bg-warmwhite p-5 shadow-soft sm:p-6">
            <h2 className="mb-3 font-sans text-base font-semibold text-espresso">
              Próximas citas
            </h2>
            {loading ? (
              <div className="h-12 animate-pulse rounded-xl bg-beige/60" />
            ) : summary && summary.upcomingAppointments.length > 0 ? (
              <ul className="space-y-2.5">
                {summary.upcomingAppointments.map((apt) => (
                  <li
                    key={apt.id}
                    className="flex items-center justify-between rounded-2xl border border-nude/60 bg-ivory/40 px-4 py-2.5 text-sm"
                  >
                    <div>
                      <p className="font-semibold text-espresso">{apt.clientName}</p>
                      <p className="text-xs text-taupe">{apt.services.join(', ')}</p>
                    </div>
                    <div className="text-right text-xs">
                      <p className="font-semibold text-dustyrose-600">
                        {formatShortDate(apt.appointmentDate)}
                      </p>
                      <p className="text-taupe">{apt.startTime}</p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-taupe">No hay citas próximas programadas todavía.</p>
            )}
          </div>
        </div>

        <div className="space-y-6">
          {/* Seguimiento rápido */}
          <div className="rounded-3xl border border-nude bg-warmwhite p-5 shadow-soft sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-sans text-base font-semibold text-espresso">
                Seguimiento rápido
              </h2>
              <div className="flex items-center gap-3">
                <Link
                  to="/notificaciones"
                  className="text-xs font-semibold text-taupe hover:text-espresso hover:underline"
                >
                  Notificaciones ({summary?.metrics.unreadNotificationsCount ?? 0} nuevas)
                </Link>
                <Link
                  to="/pagos-pendientes"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-dustyrose-600 hover:underline"
                >
                  <span>Gestionar</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            <div className="mb-4 grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-2xl bg-ivory p-3">
                <p className="text-[11px] text-taupe">Clientas con saldo</p>
                <p className="text-lg font-bold text-espresso">
                  {loading ? '...' : summary?.metrics.clientsWithDebtCount ?? 0}
                </p>
              </div>
              <div className="rounded-2xl bg-ivory p-3">
                <p className="text-[11px] text-taupe">Recordatorios hoy</p>
                <p className="text-lg font-bold text-dustyrose-600">
                  {loading ? '...' : summary?.metrics.pendingRemindersCount ?? 0}
                </p>
              </div>
              <div className="rounded-2xl bg-ivory p-3">
                <p className="text-[11px] text-taupe">Próximos</p>
                <p className="text-lg font-bold text-espresso">
                  {loading ? '...' : summary?.metrics.upcomingRemindersCount ?? 0}
                </p>
              </div>
            </div>

            {summary && summary.dueReminders && summary.dueReminders.length > 0 && (
              <ul className="mb-4 space-y-2">
                {summary.dueReminders.map((r) => (
                  <li
                    key={r.id}
                    className="flex items-center justify-between rounded-xl border border-dustyrose-400/30 bg-dustyrose-50/50 px-3.5 py-2 text-xs"
                  >
                    <span>
                      <strong>{r.clientName}</strong> · Día {r.triggerDayOffset}
                    </span>
                    <Link
                      to="/pagos-pendientes"
                      className="font-bold text-dustyrose-600 hover:underline"
                    >
                      {formatCRC(r.balanceDue)} · Revisar
                    </Link>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex items-center justify-between border-t border-nude/60 pt-3">
              <h3 className="font-sans text-sm font-semibold text-espresso">
                Pagos pendientes de atención
              </h3>
              <Link
                to="/pagos-pendientes"
                className="inline-flex items-center gap-1 text-xs font-semibold text-dustyrose-600 hover:underline"
              >
                <span>Revisar todos</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="mt-3">
              {loading ? (
                <div className="space-y-2">
                  <div className="h-12 animate-pulse rounded-xl bg-beige/60" />
                </div>
              ) : summary && summary.pendingPayments.length > 0 ? (
                <ul className="space-y-3">
                  {summary.pendingPayments.map((tx) => (
                    <li
                      key={tx.id}
                      className="flex items-center justify-between rounded-2xl border border-nude/70 bg-ivory/60 px-4 py-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-espresso">{tx.clientName}</p>
                        <p className="text-xs text-taupe">
                          Servicio del {formatShortDate(tx.serviceDate)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold text-dustyrose-600">
                          {formatCRC(tx.balanceDue)}
                        </p>
                        <p className="text-xs text-taupe">de {formatCRC(tx.totalAmount)}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="rounded-2xl bg-beige/50 p-5 text-center">
                  <p className="text-sm text-taupe">
                    ¡Todo al día! No hay clientas con saldos pendientes.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
