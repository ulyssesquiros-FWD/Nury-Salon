import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Wallet, Trash2 } from 'lucide-react';
import api, { getApiErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import {
  AppointmentItem,
  ClientItem,
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
  ServiceItem,
  ServiceTransactionRecord,
} from '../types/salon';
import { Modal } from '../components/Modal';
import { ClientAutocomplete } from '../components/ClientAutocomplete';
import { PaymentStatusBadge } from '../components/StatusBadge';
import { formatCRC, formatShortDate, getCostaRicaDateInput } from '../utils/format';

interface DraftLine {
  key: string;
  serviceId: number | null;
  serviceNameSnapshot: string;
  quantity: number;
  unitPrice: number;
}

export function TransactionsPage() {
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [transactions, setTransactions] = useState<ServiceTransactionRecord[]>([]);
  const [summary, setSummary] = useState({
    totalSales: 0,
    totalCollected: 0,
    totalPendingBalance: 0,
  });
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal registrar servicio / ingreso
  const [formOpen, setFormOpen] = useState(false);
  const [linkedAppointmentId, setLinkedAppointmentId] = useState<number | null>(null);
  const [selectedClient, setSelectedClient] = useState<ClientItem | null>(null);
  const [serviceDate, setServiceDate] = useState(getCostaRicaDateInput());
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [discount, setDiscount] = useState('0');
  const [paymentMode, setPaymentMode] = useState<'full' | 'partial' | 'pending'>('full');
  const [partialAmount, setPartialAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Modal abono rápido
  const [abonoTarget, setAbonoTarget] = useState<ServiceTransactionRecord | null>(null);
  const [abonoAmount, setAbonoAmount] = useState('');
  const [abonoMethod, setAbonoMethod] = useState<PaymentMethod>('sinpe_movil');
  const [abonoSaving, setAbonoSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [txRes, srvRes] = await Promise.all([
        api.get('/transactions', { params: { limit: 40 } }),
        api.get('/services'),
      ]);
      setTransactions(txRes.data.items || []);
      setSummary(
        txRes.data.summary || {
          totalSales: 0,
          totalCollected: 0,
          totalPendingBalance: 0,
        }
      );
      setServices(srvRes.data.items || []);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudieron cargar los ingresos.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openWalkInForm = useCallback(() => {
    setLinkedAppointmentId(null);
    setSelectedClient(null);
    setServiceDate(getCostaRicaDateInput());
    setLines([]);
    setDiscount('0');
    setPaymentMode('full');
    setPartialAmount('');
    setPaymentMethod('cash');
    setNotes('');
    setFormOpen(true);
  }, []);

  // Pre-cargar desde ?appointmentId= o ?new=1
  useEffect(() => {
    const aptId = searchParams.get('appointmentId');
    const isNew = searchParams.get('new');

    if (aptId) {
      (async () => {
        try {
          const res = await api.get(`/appointments/${aptId}`);
          const apt: AppointmentItem = res.data.appointment;
          setLinkedAppointmentId(apt.id);
          if (apt.client) {
            setSelectedClient({
              id: apt.client.id,
              fullName: apt.client.fullName,
              phone: apt.client.phone,
              email: null,
              birthDate: null,
              registeredAt: '',
              personalNotes: null,
              servicePreferences: null,
              observations: null,
              isActive: true,
            });
          }
          setServiceDate(apt.appointmentDate);
          setLines(
            (apt.appointmentServices || []).map((s, idx) => ({
              key: `${s.serviceId}-${idx}`,
              serviceId: s.serviceId,
              serviceNameSnapshot: s.serviceNameSnapshot,
              quantity: 1,
              unitPrice: Number(s.unitPrice),
            }))
          );
          setDiscount('0');
          setPaymentMode('full');
          setPartialAmount('');
          setPaymentMethod('cash');
          setNotes(apt.notes || '');
          setFormOpen(true);
        } catch (err) {
          showToast(getApiErrorMessage(err, 'No se pudo cargar la cita.'), 'error');
        } finally {
          setSearchParams({}, { replace: true });
        }
      })();
    } else if (isNew === '1') {
      openWalkInForm();
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams, openWalkInForm, showToast]);

  const addServiceLine = (srv: ServiceItem) => {
    setLines((prev) => [
      ...prev,
      {
        key: `${srv.id}-${Date.now()}-${Math.random()}`,
        serviceId: srv.id,
        serviceNameSnapshot: srv.name,
        quantity: 1,
        unitPrice: Number(srv.defaultPrice),
      },
    ]);
  };

  const updateLinePrice = (key: string, value: number) => {
    setLines((prev) =>
      prev.map((l) => (l.key === key ? { ...l, unitPrice: Math.max(0, value) } : l))
    );
  };

  const removeLine = (key: string) => {
    setLines((prev) => prev.filter((l) => l.key !== key));
  };

  const totals = useMemo(() => {
    const subtotal = lines.reduce((acc, l) => acc + l.unitPrice * l.quantity, 0);
    const disc = Math.max(0, Number(discount || 0));
    const total = Math.max(0, subtotal - disc);
    const paid =
      paymentMode === 'full'
        ? total
        : paymentMode === 'partial'
        ? Math.min(total, Math.max(0, Number(partialAmount || 0)))
        : 0;
    const balance = Math.max(0, total - paid);
    return { subtotal, disc, total, paid, balance };
  }, [lines, discount, paymentMode, partialAmount]);

  const handleSaveTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient) {
      showToast('Selecciona o crea una clienta.', 'error');
      return;
    }
    if (lines.length === 0) {
      showToast('Agrega al menos un servicio realizado.', 'error');
      return;
    }

    setSaving(true);
    try {
      const res = await api.post('/transactions', {
        appointmentId: linkedAppointmentId,
        clientId: selectedClient.id,
        serviceDate,
        discount: totals.disc,
        notes: notes.trim() || null,
        items: lines.map((l) => ({
          serviceId: l.serviceId,
          serviceNameSnapshot: l.serviceNameSnapshot,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
        })),
        initialPayment:
          totals.paid > 0
            ? {
                amount: totals.paid,
                paymentMethod,
                paidAt: serviceDate,
              }
            : null,
      });
      showToast(res.data.message || 'Servicio registrado correctamente.');
      setFormOpen(false);
      loadData();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudo registrar el ingreso.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAbono = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!abonoTarget) return;
    setAbonoSaving(true);
    try {
      const res = await api.post('/payments', {
        transactionId: abonoTarget.id,
        amount: Number(abonoAmount),
        paymentMethod: abonoMethod,
        paidAt: getCostaRicaDateInput(),
      });
      showToast(res.data.message || 'Abono registrado.');
      setAbonoTarget(null);
      loadData();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudo registrar el abono.'), 'error');
    } finally {
      setAbonoSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-serif-brand text-2xl font-semibold text-espresso">
            Ingresos y servicios realizados
          </h1>
          <p className="text-sm text-taupe">
            Registra los servicios realizados y separa claramente el dinero recibido de los saldos
            pendientes.
          </p>
        </div>
        <button
          type="button"
          onClick={openWalkInForm}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-dustyrose-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-dustyrose-600"
        >
          <Plus className="h-4 w-4" />
          <span>Registrar servicio</span>
        </button>
      </div>

      {/* Separación clara entre cobrado, vendido y pendiente */}
      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-nude bg-warmwhite p-5 shadow-soft">
          <p className="text-xs font-medium text-taupe">Dinero efectivamente recibido</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700">
            {formatCRC(summary.totalCollected)}
          </p>
        </div>
        <div className="rounded-2xl border border-nude bg-warmwhite p-5 shadow-soft">
          <p className="text-xs font-medium text-taupe">Total en servicios realizados</p>
          <p className="mt-1 text-2xl font-bold text-espresso">{formatCRC(summary.totalSales)}</p>
        </div>
        <div className="rounded-2xl border border-nude bg-warmwhite p-5 shadow-soft">
          <p className="text-xs font-medium text-taupe">Saldo pendiente por cobrar</p>
          <p className="mt-1 text-2xl font-bold text-dustyrose-600">
            {formatCRC(summary.totalPendingBalance)}
          </p>
        </div>
      </section>

      {/* Historial de operaciones */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-beige/60" />
          ))}
        </div>
      ) : transactions.length === 0 ? (
        <div className="rounded-3xl border border-nude bg-warmwhite p-8 text-center shadow-soft">
          <p className="mb-3 text-sm text-taupe">Aún no has registrado servicios realizados.</p>
          <button
            type="button"
            onClick={openWalkInForm}
            className="inline-flex items-center gap-2 rounded-xl bg-dustyrose-500 px-4 py-2 text-sm font-semibold text-white"
          >
            <Plus className="h-4 w-4" />
            <span>Registrar primer servicio</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {transactions.map((tx) => (
            <div
              key={tx.id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-nude bg-warmwhite p-5 shadow-soft sm:flex-row sm:items-center"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-sans text-base font-semibold text-espresso">
                    {tx.client?.fullName || 'Clienta'}
                  </h2>
                  <PaymentStatusBadge status={tx.paymentStatus} />
                </div>
                <p className="text-xs text-taupe">
                  {formatShortDate(tx.serviceDate)} ·{' '}
                  {(tx.items || []).map((i) => i.serviceNameSnapshot).join(', ')}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <div className="text-left sm:text-right">
                  <p className="text-sm font-bold text-espresso">
                    Total: {formatCRC(tx.totalAmount)}
                  </p>
                  <p className="text-xs text-taupe">
                    Recibido: {formatCRC(tx.amountPaid)} · Saldo:{' '}
                    <span className="font-semibold text-dustyrose-600">
                      {formatCRC(tx.balanceDue)}
                    </span>
                  </p>
                </div>

                {Number(tx.balanceDue) > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setAbonoTarget(tx);
                      setAbonoAmount(String(tx.balanceDue));
                      setAbonoMethod('sinpe_movil');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-dustyrose-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-dustyrose-600"
                  >
                    <Wallet className="h-3.5 w-3.5" />
                    <span>Registrar abono</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Registrar Servicio Realizado */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={linkedAppointmentId ? 'Completar cita y registrar servicio' : 'Registrar servicio'}
        subtitle="Precios precargados desde tu catálogo y cálculo automático de saldo."
        maxWidth="xl"
      >
        <form onSubmit={handleSaveTransaction} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold uppercase text-taupe">
                Clienta
              </label>
              <ClientAutocomplete
                selectedClient={selectedClient}
                onSelect={setSelectedClient}
                allowQuickCreate={!linkedAppointmentId}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase text-taupe">
                Fecha
              </label>
              <input
                type="date"
                required
                value={serviceDate}
                onChange={(e) => setServiceDate(e.target.value)}
                className="w-full rounded-xl border border-nude bg-ivory/60 px-3 py-2.5 text-sm text-espresso outline-none focus:border-dustyrose-400"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase text-taupe">
              Agregar servicios realizados
            </label>
            <div className="flex flex-wrap gap-2">
              {services.map((srv) => (
                <button
                  key={srv.id}
                  type="button"
                  onClick={() => addServiceLine(srv)}
                  className="rounded-xl border border-nude bg-ivory px-3 py-1.5 text-xs font-medium text-espresso transition hover:border-dustyrose-400 hover:bg-dustyrose-50"
                >
                  + {srv.name} ({formatCRC(srv.defaultPrice)})
                </button>
              ))}
            </div>
          </div>

          {lines.length > 0 && (
            <div className="space-y-2 rounded-2xl border border-nude bg-ivory/60 p-3">
              {lines.map((l) => (
                <div key={l.key} className="flex items-center justify-between gap-2 text-sm">
                  <span className="flex-1 font-medium text-espresso">{l.serviceNameSnapshot}</span>
                  <input
                    type="number"
                    min="0"
                    step="100"
                    value={l.unitPrice}
                    onChange={(e) => updateLinePrice(l.key, Number(e.target.value))}
                    className="w-28 rounded-xl border border-nude bg-warmwhite px-2.5 py-1 text-right text-sm text-espresso"
                  />
                  <button
                    type="button"
                    onClick={() => removeLine(l.key)}
                    className="rounded-lg p-1 text-taupe hover:text-red-600"
                    aria-label="Quitar servicio"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-espresso">
                Descuento (₡)
              </label>
              <input
                type="number"
                min="0"
                step="100"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2 text-sm text-espresso"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-espresso">
                ¿Cómo pagó hoy?
              </label>
              <select
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as 'full' | 'partial' | 'pending')}
                className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2 text-sm text-espresso"
              >
                <option value="full">Pagó completo hoy</option>
                <option value="partial">Dio un abono (pago parcial)</option>
                <option value="pending">Quedó pendiente por cobrar</option>
              </select>
            </div>
          </div>

          {paymentMode !== 'pending' && (
            <div className="grid gap-4 sm:grid-cols-2">
              {paymentMode === 'partial' && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-espresso">
                    Monto abonado hoy (₡)
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    max={totals.total}
                    step="any"
                    value={partialAmount}
                    onChange={(e) => setPartialAmount(e.target.value)}
                    placeholder="Ej. 10000"
                    className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2 text-sm text-espresso"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-espresso">
                  Método de pago
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2 text-sm text-espresso"
                >
                  {Object.entries(PAYMENT_METHOD_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Observaciones (opcional)"
            className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2 text-sm text-espresso"
          />

          <div className="flex flex-col justify-between gap-3 rounded-2xl bg-beige/70 p-4 sm:flex-row sm:items-center">
            <div className="space-y-0.5 text-xs text-espresso">
              <p>
                <strong>Total operación:</strong> {formatCRC(totals.total)}
              </p>
              <p>
                <strong>Recibido hoy:</strong> {formatCRC(totals.paid)} ·{' '}
                <strong className="text-dustyrose-600">Saldo pendiente:</strong>{' '}
                {formatCRC(totals.balance)}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-xl border border-nude bg-warmwhite px-4 py-2 text-sm font-medium text-taupe"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-dustyrose-500 px-5 py-2 text-sm font-semibold text-white hover:bg-dustyrose-600 disabled:opacity-60"
              >
                {saving ? 'Guardando...' : 'Guardar servicio'}
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Modal Abono Rápido */}
      <Modal
        open={Boolean(abonoTarget)}
        onClose={() => setAbonoTarget(null)}
        title="Registrar abono"
        subtitle={
          abonoTarget
            ? `${abonoTarget.client?.fullName} · Saldo pendiente: ${formatCRC(
                abonoTarget.balanceDue
              )}`
            : undefined
        }
      >
        <form onSubmit={handleAbono} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-espresso">Monto (₡)</label>
              <input
                type="number"
                required
                min="1"
                max={abonoTarget ? Number(abonoTarget.balanceDue) : undefined}
                step="any"
                value={abonoAmount}
                onChange={(e) => setAbonoAmount(e.target.value)}
                className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-espresso">Método</label>
              <select
                value={abonoMethod}
                onChange={(e) => setAbonoMethod(e.target.value as PaymentMethod)}
                className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso"
              >
                {Object.entries(PAYMENT_METHOD_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAbonoTarget(null)}
              className="rounded-xl border border-nude px-4 py-2 text-sm font-medium text-taupe"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={abonoSaving}
              className="rounded-xl bg-dustyrose-500 px-5 py-2 text-sm font-semibold text-white hover:bg-dustyrose-600 disabled:opacity-60"
            >
              {abonoSaving ? 'Guardando...' : 'Confirmar abono'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
