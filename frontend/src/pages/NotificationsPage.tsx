import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Check, CheckCheck, Clock, Eye } from 'lucide-react';
import api, { getApiErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { Modal } from '../components/Modal';
import { getCostaRicaDateInput } from '../utils/format';

interface NotificationItem {
  id: number;
  type:
    | 'appointment_upcoming'
    | 'appointment_tomorrow'
    | 'payment_confirmation'
    | 'payment_overdue'
    | 'reminder_due'
    | 'expense_alert'
    | 'system';
  title: string;
  message: string;
  referenceType: string | null;
  referenceId: number | null;
  status: 'new' | 'seen' | 'resolved' | 'postponed';
  postponedUntil: string | null;
  createdAt?: string;
  created_at?: string;
}

const TYPE_LABELS: Record<string, string> = {
  reminder_due: 'Recordatorio de pago',
  payment_overdue: 'Pago vencido',
  payment_confirmation: 'Confirmación de pago',
  appointment_tomorrow: 'Citas de mañana',
  appointment_upcoming: 'Cita pendiente de confirmar',
  expense_alert: 'Alerta financiera / gastos',
  system: 'Sistema',
};

const STATUS_LABELS: Record<string, { label: string; style: string }> = {
  new: { label: 'Nueva', style: 'bg-dustyrose-100 text-dustyrose-600 border-dustyrose-400/40' },
  seen: { label: 'Vista', style: 'bg-beige text-espresso border-nude' },
  resolved: { label: 'Resuelta', style: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  postponed: { label: 'Pospuesta', style: 'bg-champagne-100 text-champagne-600 border-champagne-400/40' },
};

export function NotificationsPage() {
  const { showToast } = useToast();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [filterType, setFilterType] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterStart, setFilterStart] = useState('');
  const [filterEnd, setFilterEnd] = useState('');
  const [loading, setLoading] = useState(true);

  const [postponeTarget, setPostponeTarget] = useState<NotificationItem | null>(null);
  const [postponeDate, setPostponeDate] = useState(getCostaRicaDateInput());

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/notifications', {
        params: {
          type: filterType || undefined,
          status: filterStatus || undefined,
          startDate: filterStart || undefined,
          endDate: filterEnd || undefined,
          page,
          limit: 15,
        },
      });
      setItems(res.data.items || []);
      setUnreadCount(res.data.unreadCount || 0);
      setTotalPages(res.data.pagination?.totalPages || 1);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudieron cargar las notificaciones.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [filterType, filterStatus, filterStart, filterEnd, page, showToast]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const changeStatus = async (
    notif: NotificationItem,
    status: 'seen' | 'resolved' | 'postponed',
    postponedUntil?: string
  ) => {
    try {
      await api.patch(`/notifications/${notif.id}/status`, {
        status,
        ...(postponedUntil ? { postponedUntil } : {}),
      });
      showToast('Notificación actualizada.');
      loadNotifications();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudo actualizar la notificación.'), 'error');
    }
  };

  const handleMarkAllSeen = async () => {
    try {
      await api.post('/notifications/mark-all-seen');
      showToast('Todas las notificaciones nuevas se marcaron como vistas.');
      loadNotifications();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudieron actualizar.'), 'error');
    }
  };

  const handlePostponeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!postponeTarget) return;
    await changeStatus(postponeTarget, 'postponed', postponeDate);
    setPostponeTarget(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-serif-brand text-2xl font-semibold text-espresso">
            Centro de notificaciones
          </h1>
          <p className="text-sm text-taupe">
            Avisos automáticos de recordatorios de pago, citas próximas y alertas del salón.
          </p>
        </div>

        <button
          type="button"
          onClick={handleMarkAllSeen}
          disabled={unreadCount === 0}
          className="inline-flex items-center gap-2 rounded-xl border border-nude bg-warmwhite px-4 py-2 text-xs font-semibold text-espresso shadow-sm transition hover:bg-beige disabled:opacity-50"
        >
          <CheckCheck className="h-4 w-4 text-dustyrose-500" />
          <span>Marcar todas vistas ({unreadCount})</span>
        </button>
      </div>

      {/* Filtros sencillos */}
      <section className="grid gap-3 rounded-2xl border border-nude bg-warmwhite p-4 shadow-soft sm:grid-cols-4">
        <select
          value={filterType}
          onChange={(e) => {
            setFilterType(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-nude bg-ivory/60 px-3 py-2 text-xs text-espresso"
        >
          <option value="">Todos los tipos</option>
          {Object.entries(TYPE_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>

        <select
          value={filterStatus}
          onChange={(e) => {
            setFilterStatus(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-nude bg-ivory/60 px-3 py-2 text-xs text-espresso"
        >
          <option value="">Todos los estados</option>
          <option value="new">Nuevas</option>
          <option value="seen">Vistas</option>
          <option value="resolved">Resueltas</option>
          <option value="postponed">Pospuestas</option>
        </select>

        <input
          type="date"
          value={filterStart}
          onChange={(e) => {
            setFilterStart(e.target.value);
            setPage(1);
          }}
          aria-label="Fecha inicio"
          className="rounded-xl border border-nude bg-ivory/60 px-3 py-2 text-xs text-espresso"
        />

        <input
          type="date"
          value={filterEnd}
          onChange={(e) => {
            setFilterEnd(e.target.value);
            setPage(1);
          }}
          aria-label="Fecha fin"
          className="rounded-xl border border-nude bg-ivory/60 px-3 py-2 text-xs text-espresso"
        />
      </section>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-beige/60" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-3xl border border-nude bg-warmwhite p-8 text-center shadow-soft">
          <Bell className="mx-auto mb-2 h-8 w-8 text-dustyrose-400" />
          <p className="text-sm text-taupe">
            No hay notificaciones con los filtros seleccionados.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((n) => {
            const st = STATUS_LABELS[n.status] || STATUS_LABELS.new;
            const isReminder = n.referenceType === 'payment_reminder';
            return (
              <div
                key={n.id}
                className={`flex flex-col justify-between gap-4 rounded-2xl border bg-warmwhite p-5 shadow-soft lg:flex-row lg:items-center ${
                  n.status === 'new' ? 'border-dustyrose-400/60' : 'border-nude'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-champagne-100 px-2.5 py-0.5 text-[11px] font-semibold text-champagne-600">
                      {TYPE_LABELS[n.type] || n.type}
                    </span>
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${st.style}`}
                    >
                      {st.label}
                    </span>
                    <span className="text-[11px] text-taupe">
                      {new Date(n.createdAt || n.created_at || '').toLocaleString('es-CR', {
                        timeZone: 'America/Costa_Rica',
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <h2 className="font-sans text-base font-semibold text-espresso">{n.title}</h2>
                  <p className="text-sm text-taupe">{n.message}</p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {isReminder && (
                    <Link
                      to="/pagos-pendientes"
                      className="inline-flex items-center gap-1 rounded-xl bg-dustyrose-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-dustyrose-600"
                    >
                      <span>Revisar pago</span>
                    </Link>
                  )}

                  {n.status === 'new' && (
                    <button
                      type="button"
                      onClick={() => changeStatus(n, 'seen')}
                      className="inline-flex items-center gap-1 rounded-xl border border-nude bg-ivory px-3 py-1.5 text-xs font-semibold text-espresso hover:bg-beige"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Marcar vista</span>
                    </button>
                  )}

                  {n.status !== 'resolved' && (
                    <>
                      <button
                        type="button"
                        onClick={() => changeStatus(n, 'resolved')}
                        className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Resolver</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPostponeTarget(n);
                          setPostponeDate(getCostaRicaDateInput());
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-nude px-3 py-1.5 text-xs font-medium text-taupe hover:bg-beige"
                      >
                        <Clock className="h-3.5 w-3.5" />
                        <span>Posponer</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-xl border border-nude bg-warmwhite px-3 py-1.5 text-xs font-semibold text-espresso disabled:opacity-50"
              >
                Anterior
              </button>
              <span className="text-xs text-taupe">
                Página {page} de {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-xl border border-nude bg-warmwhite px-3 py-1.5 text-xs font-semibold text-espresso disabled:opacity-50"
              >
                Siguiente
              </button>
            </div>
          )}
        </div>
      )}

      <Modal
        open={Boolean(postponeTarget)}
        onClose={() => setPostponeTarget(null)}
        title="Posponer notificación"
        subtitle={postponeTarget?.title}
      >
        <form onSubmit={handlePostponeSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-espresso">
              Volver a mostrar el:
            </label>
            <input
              type="date"
              required
              min={getCostaRicaDateInput()}
              value={postponeDate}
              onChange={(e) => setPostponeDate(e.target.value)}
              className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPostponeTarget(null)}
              className="rounded-xl border border-nude px-4 py-2 text-sm text-taupe"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-dustyrose-500 px-5 py-2 text-sm font-semibold text-white"
            >
              Posponer
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
