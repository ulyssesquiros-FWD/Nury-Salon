import React, { useCallback, useEffect, useState } from 'react';
import {
  Wallet,
  History,
  Phone,
  CheckCircle2,
  Clock,
  AlertCircle,
  Copy,
} from 'lucide-react';
import api, { getApiErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import {
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
  PaymentRecord,
  PaymentStatus,
} from '../types/salon';
import { Modal } from '../components/Modal';
import { PaymentStatusBadge } from '../components/StatusBadge';
import { addDays, formatCRC, formatShortDate, getCostaRicaDateInput } from '../utils/format';

interface FollowupReminder {
  id: number;
  scheduledDate: string;
  triggerDayOffset: number;
  status: string;
  nextFollowupDate: string | null;
  notes: string | null;
  resolvedByName?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
}

interface PendingFollowupItem {
  id: number;
  clientId: number;
  serviceDate: string;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  paymentStatus: PaymentStatus;
  daysElapsed: number;
  nextReminderDate: string;
  suggestedMessage: string;
  latestReminder: FollowupReminder | null;
  client?: { id: number; fullName: string; phone: string };
  items?: Array<{ id: number; serviceNameSnapshot: string }>;
  payments?: PaymentRecord[];
}

interface FollowupHistoryData {
  transaction: PendingFollowupItem;
  reminders: FollowupReminder[];
  payments: PaymentRecord[];
}

const REMINDER_STATUS_LABEL: Record<string, string> = {
  pending: 'Programado',
  notified: 'Requiere revisión',
  paid_confirmed: 'Pago confirmado',
  unpaid_kept: 'Confirmada pendiente',
  postponed: 'Pospuesto',
  cancelled: 'Cerrado',
};

export function PendingPaymentsPage() {
  const { showToast } = useToast();
  const [items, setItems] = useState<PendingFollowupItem[]>([]);
  const [totalPending, setTotalPending] = useState(0);
  const [loading, setLoading] = useState(true);

  // Modal Sí, ya pagó / Registrar abono
  const [payTarget, setPayTarget] = useState<PendingFollowupItem | null>(null);
  const [payMode, setPayMode] = useState<'confirm' | 'partial'>('confirm');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('sinpe_movil');
  const [paidAt, setPaidAt] = useState(getCostaRicaDateInput());
  const [notes, setNotes] = useState('');
  const [savingPay, setSavingPay] = useState(false);

  // Modal Todavía no ha pagado / Posponer
  const [followupTarget, setFollowupTarget] = useState<PendingFollowupItem | null>(null);
  const [followupAction, setFollowupAction] = useState<'unpaid' | 'postpone'>('postpone');
  const [nextFollowupDate, setNextFollowupDate] = useState(addDays(getCostaRicaDateInput(), 3));
  const [followupNotes, setFollowupNotes] = useState('');
  const [savingFollowup, setSavingFollowup] = useState(false);

  // Modal Ver historial completo
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyData, setHistoryData] = useState<FollowupHistoryData | null>(null);

  const loadPending = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/reminders/pending-followup', {
        params: { limit: 40 },
      });
      setItems(res.data.items || []);
      setTotalPending(res.data.totalPendingBalance || 0);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudieron cargar los pagos pendientes.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadPending();
  }, [loadPending]);

  const openPayModal = (item: PendingFollowupItem, mode: 'confirm' | 'partial') => {
    setPayTarget(item);
    setPayMode(mode);
    setAmount(mode === 'confirm' ? String(item.balanceDue) : '');
    setPaymentMethod('sinpe_movil');
    setPaidAt(getCostaRicaDateInput());
    setNotes('');
  };

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    setSavingPay(true);
    try {
      if (payTarget.latestReminder && payMode === 'confirm') {
        const res = await api.post(`/reminders/${payTarget.latestReminder.id}/confirm-paid`, {
          amount: Number(amount),
          paymentMethod,
          paidAt,
          notes: notes.trim() || null,
        });
        showToast(res.data.message || 'Pago confirmado correctamente.');
      } else {
        const res = await api.post('/payments', {
          transactionId: payTarget.id,
          amount: Number(amount),
          paymentMethod,
          paidAt,
          notes: notes.trim() || null,
        });
        showToast(res.data.message || 'Abono registrado correctamente.');
      }
      setPayTarget(null);
      loadPending();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudo registrar el pago.'), 'error');
    } finally {
      setSavingPay(false);
    }
  };

  const openFollowupModal = (item: PendingFollowupItem, action: 'unpaid' | 'postpone') => {
    setFollowupTarget(item);
    setFollowupAction(action);
    setNextFollowupDate(addDays(getCostaRicaDateInput(), action === 'unpaid' ? 7 : 3));
    setFollowupNotes('');
  };

  const handleFollowupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!followupTarget?.latestReminder) return;
    setSavingFollowup(true);
    try {
      const endpoint =
        followupAction === 'unpaid'
          ? `/reminders/${followupTarget.latestReminder.id}/confirm-unpaid`
          : `/reminders/${followupTarget.latestReminder.id}/postpone`;

      const res = await api.post(endpoint, {
        nextFollowupDate,
        notes: followupNotes.trim() || null,
      });
      showToast(res.data.message || 'Seguimiento actualizado.');
      setFollowupTarget(null);
      loadPending();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudo actualizar el recordatorio.'), 'error');
    } finally {
      setSavingFollowup(false);
    }
  };

  const openHistory = async (item: PendingFollowupItem) => {
    setHistoryOpen(true);
    setHistoryLoading(true);
    try {
      const res = await api.get(`/reminders/transaction/${item.id}/history`);
      setHistoryData(res.data);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudo cargar el historial.'), 'error');
      setHistoryOpen(false);
    } finally {
      setHistoryLoading(false);
    }
  };

  const copyMessage = async (msg: string) => {
    try {
      await navigator.clipboard.writeText(msg);
      showToast('Mensaje copiado para revisar y enviar manualmente.');
    } catch {
      showToast('Selecciona el texto para copiarlo.', 'info');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-serif-brand text-2xl font-semibold text-espresso">
            Pagos pendientes y seguimiento
          </h1>
          <p className="text-sm text-taupe">
            Confirma pagos, registra abonos, pospón recordatorios o consulta el historial completo.
          </p>
        </div>

        <div className="rounded-2xl border border-dustyrose-400/40 bg-dustyrose-50 px-4 py-3">
          <p className="text-xs font-medium text-taupe">Total por cobrar ({items.length})</p>
          <p className="text-xl font-bold text-dustyrose-600">{formatCRC(totalPending)}</p>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-beige/60" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-3xl border border-nude bg-warmwhite p-8 text-center shadow-soft">
          <p className="text-sm text-taupe">
            ¡Excelente! No tienes clientas con pagos pendientes en este momento.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl border border-nude bg-warmwhite p-5 shadow-soft"
            >
              <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-sans text-base font-semibold text-espresso">
                      {item.client?.fullName || 'Clienta'}
                    </h2>
                    <PaymentStatusBadge status={item.paymentStatus} />
                    <span className="rounded-full bg-beige px-2.5 py-0.5 text-[11px] font-medium text-espresso">
                      Hace {item.daysElapsed} {item.daysElapsed === 1 ? 'día' : 'días'}
                    </span>
                    {item.latestReminder && (
                      <span className="rounded-full bg-champagne-100 px-2.5 py-0.5 text-[11px] font-semibold text-champagne-600">
                        {REMINDER_STATUS_LABEL[item.latestReminder.status] ||
                          item.latestReminder.status}
                      </span>
                    )}
                  </div>

                  {item.client?.phone && (
                    <p className="flex items-center gap-1.5 text-xs text-taupe">
                      <Phone className="h-3.5 w-3.5 text-dustyrose-500" />
                      <span>{item.client.phone}</span>
                    </p>
                  )}

                  <p className="text-xs text-taupe">
                    Servicio del {formatShortDate(item.serviceDate)} ·{' '}
                    {(item.items || []).map((i) => i.serviceNameSnapshot).join(', ')} · Próximo
                    seguimiento: <strong>{formatShortDate(item.nextReminderDate)}</strong>
                  </p>
                </div>

                <div className="text-left lg:text-right">
                  <p className="text-xs text-taupe">
                    Total: {formatCRC(item.totalAmount)} · Abonado: {formatCRC(item.amountPaid)}
                  </p>
                  <p className="text-xl font-bold text-dustyrose-600">
                    Saldo: {formatCRC(item.balanceDue)}
                  </p>
                </div>
              </div>

              {/* Mensaje sugerido revisable (sin envío automático) */}
              <div className="mt-3 flex flex-col justify-between gap-2 rounded-xl bg-ivory px-3.5 py-2.5 text-xs text-taupe sm:flex-row sm:items-center">
                <p className="italic">&ldquo;{item.suggestedMessage}&rdquo;</p>
                <button
                  type="button"
                  onClick={() => copyMessage(item.suggestedMessage)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-nude bg-warmwhite px-2.5 py-1 text-[11px] font-semibold text-espresso hover:bg-beige"
                >
                  <Copy className="h-3 w-3" />
                  <span>Copiar mensaje</span>
                </button>
              </div>

              {/* 5 acciones claras */}
              <div className="mt-4 flex flex-wrap gap-2 border-t border-nude/60 pt-3">
                <button
                  type="button"
                  onClick={() => openPayModal(item, 'confirm')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-dustyrose-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-dustyrose-600"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Sí, ya pagó</span>
                </button>

                <button
                  type="button"
                  onClick={() => openPayModal(item, 'partial')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-nude bg-ivory px-3.5 py-2 text-xs font-semibold text-espresso hover:bg-beige"
                >
                  <Wallet className="h-3.5 w-3.5 text-champagne-600" />
                  <span>Registrar abono</span>
                </button>

                {item.latestReminder && (
                  <>
                    <button
                      type="button"
                      onClick={() => openFollowupModal(item, 'unpaid')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-nude px-3 py-2 text-xs font-medium text-espresso hover:bg-beige"
                    >
                      <AlertCircle className="h-3.5 w-3.5 text-amber-700" />
                      <span>No ha pagado</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openFollowupModal(item, 'postpone')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-nude px-3 py-2 text-xs font-medium text-taupe hover:bg-beige"
                    >
                      <Clock className="h-3.5 w-3.5" />
                      <span>Posponer</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => openHistory(item)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-nude px-3 py-2 text-xs font-medium text-taupe hover:bg-beige"
                >
                  <History className="h-3.5 w-3.5" />
                  <span>Ver historial</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Confirmar Pago / Registrar Abono */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={payMode === 'confirm' ? 'Confirmar pago recibido' : 'Registrar abono'}
        subtitle={
          payTarget
            ? `${payTarget.client?.fullName} · Saldo pendiente: ${formatCRC(payTarget.balanceDue)}`
            : undefined
        }
      >
        <form onSubmit={handleConfirmPayment} className="space-y-4">
          {payTarget && (
            <button
              type="button"
              onClick={() => setAmount(String(payTarget.balanceDue))}
              className="rounded-xl border border-dustyrose-400/50 bg-dustyrose-50 px-3 py-1.5 text-xs font-semibold text-dustyrose-600"
            >
              Saldo total ({formatCRC(payTarget.balanceDue)})
            </button>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-espresso">
                Monto recibido (₡)
              </label>
              <input
                type="number"
                required
                min="1"
                max={payTarget ? Number(payTarget.balanceDue) : undefined}
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Ej. 15000"
                className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-espresso">
                Método de pago
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso"
              >
                {Object.entries(PAYMENT_METHOD_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-espresso">Fecha del pago</label>
            <input
              type="date"
              required
              value={paidAt}
              onChange={(e) => setPaidAt(e.target.value)}
              className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-espresso">
              Observación (opcional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Comprobante SINPE"
              className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPayTarget(null)}
              className="rounded-xl border border-nude px-4 py-2 text-sm text-taupe"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingPay}
              className="rounded-xl bg-dustyrose-500 px-5 py-2 text-sm font-semibold text-white hover:bg-dustyrose-600 disabled:opacity-60"
            >
              {savingPay ? 'Confirmando...' : 'Confirmar pago'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Todavía no ha pagado / Posponer */}
      <Modal
        open={Boolean(followupTarget)}
        onClose={() => setFollowupTarget(null)}
        title={
          followupAction === 'unpaid'
            ? 'Confirmar deuda pendiente'
            : 'Posponer recordatorio'
        }
        subtitle={
          followupTarget
            ? `${followupTarget.client?.fullName} · Saldo actual: ${formatCRC(
                followupTarget.balanceDue
              )}`
            : undefined
        }
      >
        <form onSubmit={handleFollowupSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-espresso">
              Próxima fecha de seguimiento
            </label>
            <input
              type="date"
              required
              min={getCostaRicaDateInput()}
              value={nextFollowupDate}
              onChange={(e) => setNextFollowupDate(e.target.value)}
              className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-espresso">
              Nota de seguimiento (opcional)
            </label>
            <input
              type="text"
              value={followupNotes}
              onChange={(e) => setFollowupNotes(e.target.value)}
              placeholder="Ej. Indicó que paga el viernes"
              className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFollowupTarget(null)}
              className="rounded-xl border border-nude px-4 py-2 text-sm text-taupe"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingFollowup}
              className="rounded-xl bg-dustyrose-500 px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
            >
              {savingFollowup ? 'Guardando...' : 'Guardar seguimiento'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Historial Completo */}
      <Modal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title="Historial de seguimiento y pagos"
        subtitle={historyData?.transaction.client?.fullName}
        maxWidth="2xl"
      >
        {historyLoading || !historyData ? (
          <div className="h-32 animate-pulse rounded-2xl bg-beige/60" />
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-2xl bg-ivory p-3">
                <p className="text-xs text-taupe">Total</p>
                <p className="text-base font-bold text-espresso">
                  {formatCRC(historyData.transaction.totalAmount)}
                </p>
              </div>
              <div className="rounded-2xl bg-ivory p-3">
                <p className="text-xs text-taupe">Abonado</p>
                <p className="text-base font-bold text-emerald-700">
                  {formatCRC(historyData.transaction.amountPaid)}
                </p>
              </div>
              <div className="rounded-2xl bg-ivory p-3">
                <p className="text-xs text-taupe">Pendiente</p>
                <p className="text-base font-bold text-dustyrose-600">
                  {formatCRC(historyData.transaction.balanceDue)}
                </p>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold text-espresso">
                Abonos registrados ({historyData.payments.length})
              </h3>
              {historyData.payments.length === 0 ? (
                <p className="text-xs text-taupe">Sin abonos registrados aún.</p>
              ) : (
                <ul className="space-y-2">
                  {historyData.payments.map((p) => (
                    <li
                      key={p.id}
                      className="flex items-center justify-between rounded-xl bg-ivory px-3.5 py-2 text-xs"
                    >
                      <span>
                        {new Date(p.paidAt).toLocaleDateString('es-CR')} ·{' '}
                        {PAYMENT_METHOD_LABELS[p.paymentMethod]}
                        {p.notes ? ` · ${p.notes}` : ''}
                      </span>
                      <span className="font-bold text-emerald-700">{formatCRC(p.amount)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold text-espresso">
                Recordatorios y respuestas ({historyData.reminders.length})
              </h3>
              {historyData.reminders.length === 0 ? (
                <p className="text-xs text-taupe">
                  Aún no se han generado recordatorios automáticos para esta cuenta.
                </p>
              ) : (
                <ul className="space-y-2">
                  {historyData.reminders.map((r) => (
                    <li
                      key={r.id}
                      className="rounded-xl border border-nude/70 px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between font-semibold text-espresso">
                        <span>
                          Día {r.triggerDayOffset} ({formatShortDate(r.scheduledDate)})
                        </span>
                        <span className="text-dustyrose-600">
                          {REMINDER_STATUS_LABEL[r.status] || r.status}
                        </span>
                      </div>
                      {r.notes && <p className="mt-1 text-taupe">{r.notes}</p>}
                      {r.resolvedByName && (
                        <p className="mt-0.5 text-[11px] text-taupe">
                          Atendido por: {r.resolvedByName}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
