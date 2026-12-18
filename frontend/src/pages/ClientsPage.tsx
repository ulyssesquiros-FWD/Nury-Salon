import React, { useCallback, useEffect, useState } from 'react';
import {
  Search,
  UserPlus,
  Phone,
  Edit3,
  Eye,
  UserCheck,
  UserX,
} from 'lucide-react';
import api, { getApiErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { ClientItem, PAYMENT_METHOD_LABELS, AppointmentItem, ServiceTransactionRecord, PaymentRecord } from '../types/salon';
import { Modal } from '../components/Modal';
import { AppointmentStatusBadge, PaymentStatusBadge } from '../components/StatusBadge';
import { formatCRC, formatShortDate } from '../utils/format';

interface ClientProfileData {
  client: ClientItem;
  summary: {
    appointmentsCount: number;
    servicesCount: number;
    totalBilled: number;
    totalPaid: number;
    totalPending: number;
  };
  appointments: AppointmentItem[];
  transactions: ServiceTransactionRecord[];
  payments: PaymentRecord[];
}

export function ClientsPage() {
  const { showToast } = useToast();
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [search, setSearch] = useState('');
  const [includeInactive, setIncludeInactive] = useState(false);
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ClientItem | null>(null);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [personalNotes, setPersonalNotes] = useState('');
  const [servicePreferences, setServicePreferences] = useState('');
  const [saving, setSaving] = useState(false);

  const [profileOpen, setProfileOpen] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profile, setProfile] = useState<ClientProfileData | null>(null);

  const loadClients = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/clients', {
        params: {
          search: search.trim() || undefined,
          includeInactive: includeInactive ? 'true' : 'false',
          limit: 50,
        },
      });
      setClients(res.data.items || []);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudieron cargar las clientas.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [search, includeInactive, showToast]);

  useEffect(() => {
    const t = setTimeout(loadClients, 200);
    return () => clearTimeout(t);
  }, [loadClients]);

  const openCreate = () => {
    setEditing(null);
    setFullName('');
    setPhone('');
    setEmail('');
    setBirthDate('');
    setPersonalNotes('');
    setServicePreferences('');
    setFormOpen(true);
  };

  const openEdit = (c: ClientItem) => {
    setEditing(c);
    setFullName(c.fullName);
    setPhone(c.phone);
    setEmail(c.email || '');
    setBirthDate(c.birthDate || '');
    setPersonalNotes(c.personalNotes || '');
    setServicePreferences(c.servicePreferences || '');
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        fullName: fullName.trim(),
        phone: phone.trim(),
        email: email.trim() || null,
        birthDate: birthDate || null,
        personalNotes: personalNotes.trim() || null,
        servicePreferences: servicePreferences.trim() || null,
      };
      if (editing) {
        await api.put(`/clients/${editing.id}`, payload);
        showToast('Información de la clienta actualizada.');
      } else {
        await api.post('/clients', payload);
        showToast('Clienta registrada correctamente.');
      }
      setFormOpen(false);
      loadClients();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudo guardar la clienta.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (c: ClientItem) => {
    try {
      await api.patch(`/clients/${c.id}/status`, { isActive: !c.isActive });
      showToast(
        c.isActive
          ? 'Clienta desactivada (se conserva todo su historial).'
          : 'Clienta activada nuevamente.'
      );
      loadClients();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudo cambiar el estado.'), 'error');
    }
  };

  const openProfile = async (c: ClientItem) => {
    setProfileOpen(true);
    setProfileLoading(true);
    try {
      const res = await api.get(`/clients/${c.id}`);
      setProfile(res.data);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudo cargar el perfil.'), 'error');
      setProfileOpen(false);
    } finally {
      setProfileLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-serif-brand text-2xl font-semibold text-espresso">Clientas</h1>
          <p className="text-sm text-taupe">
            Consulta datos, preferencias e historial completo de cada clienta.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-dustyrose-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-dustyrose-600"
        >
          <UserPlus className="h-4 w-4" />
          <span>Registrar clienta</span>
        </button>
      </div>

      {/* Buscador simple */}
      <div className="flex flex-col gap-3 rounded-2xl border border-nude bg-warmwhite p-4 shadow-soft sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-taupe" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre o teléfono..."
            className="w-full rounded-xl border border-nude bg-ivory/60 py-2.5 pl-9 pr-3 text-sm text-espresso outline-none focus:border-dustyrose-400 focus:bg-warmwhite"
          />
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-taupe">
          <input
            type="checkbox"
            checked={includeInactive}
            onChange={(e) => setIncludeInactive(e.target.checked)}
            className="h-4 w-4 rounded border-nude text-dustyrose-500 focus:ring-dustyrose-400"
          />
          <span>Mostrar inactivas</span>
        </label>
      </div>

      {/* Lista de clientas */}
      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-2xl bg-beige/60" />
          ))}
        </div>
      ) : clients.length === 0 ? (
        <div className="rounded-3xl border border-nude bg-warmwhite p-8 text-center shadow-soft">
          <p className="mb-3 text-sm text-taupe">
            {search
              ? 'No hay clientas que coincidan con tu búsqueda.'
              : 'Aún no hay clientas registradas.'}
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-dustyrose-500 px-4 py-2 text-sm font-semibold text-white"
          >
            <UserPlus className="h-4 w-4" />
            <span>Agregar primera clienta</span>
          </button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {clients.map((c) => (
            <div
              key={c.id}
              className={`flex flex-col justify-between rounded-2xl border bg-warmwhite p-5 shadow-soft ${
                c.isActive ? 'border-nude' : 'border-stone-200 opacity-75'
              }`}
            >
              <div>
                <div className="mb-2 flex items-start justify-between gap-2">
                  <h2 className="font-sans text-base font-semibold text-espresso">
                    {c.fullName}
                  </h2>
                  {!c.isActive && (
                    <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-medium text-stone-600">
                      Inactiva
                    </span>
                  )}
                </div>
                <p className="mb-1 flex items-center gap-1.5 text-sm text-taupe">
                  <Phone className="h-3.5 w-3.5 text-dustyrose-500" />
                  <span>{c.phone}</span>
                </p>
                {c.servicePreferences && (
                  <p className="mt-2 line-clamp-2 text-xs text-taupe">
                    Preferencias: {c.servicePreferences}
                  </p>
                )}
              </div>

              <div className="mt-4 flex flex-wrap gap-2 border-t border-nude/60 pt-3">
                <button
                  type="button"
                  onClick={() => openProfile(c)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-nude bg-ivory px-3 py-1.5 text-xs font-semibold text-espresso hover:bg-beige"
                >
                  <Eye className="h-3.5 w-3.5 text-dustyrose-500" />
                  <span>Ver perfil</span>
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(c)}
                  className="inline-flex items-center gap-1 rounded-xl border border-nude px-3 py-1.5 text-xs font-medium text-taupe hover:bg-beige"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Editar</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleStatus(c)}
                  className="inline-flex items-center gap-1 rounded-xl border border-nude px-2.5 py-1.5 text-xs font-medium text-taupe hover:bg-beige"
                  title={c.isActive ? 'Desactivar clienta' : 'Activar clienta'}
                >
                  {c.isActive ? (
                    <UserX className="h-3.5 w-3.5" />
                  ) : (
                    <UserCheck className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Crear / Editar Clienta */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Editar clienta' : 'Registrar nueva clienta'}
        subtitle="Solo el nombre y el teléfono son obligatorios."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-espresso">
              Nombre completo *
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Ej. María Rodríguez"
              className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso outline-none focus:border-dustyrose-400 focus:bg-warmwhite"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-espresso">Teléfono *</label>
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Ej. 8888-8888"
                className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso outline-none focus:border-dustyrose-400 focus:bg-warmwhite"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-espresso">
                Correo (opcional)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="correo@ejemplo.com"
                className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso outline-none focus:border-dustyrose-400 focus:bg-warmwhite"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-espresso">
              Fecha de nacimiento (opcional)
            </label>
            <input
              type="date"
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso outline-none focus:border-dustyrose-400 focus:bg-warmwhite"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-espresso">
              Preferencias de servicios (opcional)
            </label>
            <input
              type="text"
              value={servicePreferences}
              onChange={(e) => setServicePreferences(e.target.value)}
              placeholder="Ej. Tinte sin amoníaco, uñas cortas"
              className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso outline-none focus:border-dustyrose-400 focus:bg-warmwhite"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-espresso">
              Notas personales (opcional)
            </label>
            <textarea
              rows={2}
              value={personalNotes}
              onChange={(e) => setPersonalNotes(e.target.value)}
              placeholder="Detalles importantes para atenderla mejor"
              className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso outline-none focus:border-dustyrose-400 focus:bg-warmwhite"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-xl border border-nude px-4 py-2 text-sm font-medium text-taupe hover:bg-beige"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-dustyrose-500 px-5 py-2 text-sm font-semibold text-white hover:bg-dustyrose-600 disabled:opacity-60"
            >
              {saving ? 'Guardando...' : 'Guardar clienta'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Perfil e Historial de la Clienta */}
      <Modal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        title={profile?.client.fullName || 'Perfil de clienta'}
        subtitle={
          profile
            ? `${profile.client.phone} · Registrada el ${formatShortDate(profile.client.registeredAt)}`
            : undefined
        }
        maxWidth="2xl"
      >
        {profileLoading || !profile ? (
          <div className="h-40 animate-pulse rounded-2xl bg-beige/60" />
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-2xl bg-ivory p-3.5">
                <p className="text-xs text-taupe">Total servicios</p>
                <p className="text-lg font-bold text-espresso">
                  {formatCRC(profile.summary.totalBilled)}
                </p>
              </div>
              <div className="rounded-2xl bg-ivory p-3.5">
                <p className="text-xs text-taupe">Total pagado</p>
                <p className="text-lg font-bold text-emerald-700">
                  {formatCRC(profile.summary.totalPaid)}
                </p>
              </div>
              <div className="rounded-2xl bg-ivory p-3.5">
                <p className="text-xs text-taupe">Saldo pendiente</p>
                <p className="text-lg font-bold text-dustyrose-600">
                  {formatCRC(profile.summary.totalPending)}
                </p>
              </div>
            </div>

            {(profile.client.servicePreferences || profile.client.personalNotes) && (
              <div className="rounded-2xl border border-nude bg-beige/40 p-4 text-xs text-espresso">
                {profile.client.servicePreferences && (
                  <p className="mb-1">
                    <strong>Preferencias:</strong> {profile.client.servicePreferences}
                  </p>
                )}
                {profile.client.personalNotes && (
                  <p>
                    <strong>Notas:</strong> {profile.client.personalNotes}
                  </p>
                )}
              </div>
            )}

            <div>
              <h3 className="mb-2 text-sm font-semibold text-espresso">
                Historial de servicios e ingresos ({profile.transactions.length})
              </h3>
              {profile.transactions.length === 0 ? (
                <p className="text-xs text-taupe">Sin servicios registrados todavía.</p>
              ) : (
                <ul className="space-y-2">
                  {profile.transactions.map((tx) => (
                    <li
                      key={tx.id}
                      className="flex items-center justify-between rounded-2xl border border-nude/70 px-4 py-2.5 text-sm"
                    >
                      <div>
                        <p className="font-medium text-espresso">
                          {(tx.items || []).map((i) => i.serviceNameSnapshot).join(', ')}
                        </p>
                        <p className="text-xs text-taupe">
                          {formatShortDate(tx.serviceDate)} · Pagado: {formatCRC(tx.amountPaid)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-espresso">{formatCRC(tx.totalAmount)}</p>
                        <PaymentStatusBadge status={tx.paymentStatus} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold text-espresso">
                Historial de citas ({profile.appointments.length})
              </h3>
              {profile.appointments.length === 0 ? (
                <p className="text-xs text-taupe">Sin citas registradas todavía.</p>
              ) : (
                <ul className="space-y-2">
                  {profile.appointments.map((apt) => (
                    <li
                      key={apt.id}
                      className="flex items-center justify-between rounded-2xl border border-nude/70 px-4 py-2.5 text-sm"
                    >
                      <div>
                        <p className="font-medium text-espresso">
                          {formatShortDate(apt.appointmentDate)} · {apt.startTime.slice(0, 5)}
                        </p>
                        <p className="text-xs text-taupe">
                          {(apt.appointmentServices || [])
                            .map((s) => s.serviceNameSnapshot)
                            .join(', ')}
                        </p>
                      </div>
                      <AppointmentStatusBadge status={apt.status} />
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold text-espresso">
                Pagos recibidos ({profile.payments.length})
              </h3>
              {profile.payments.length === 0 ? (
                <p className="text-xs text-taupe">Sin pagos registrados todavía.</p>
              ) : (
                <ul className="space-y-1.5">
                  {profile.payments.map((p) => (
                    <li
                      key={p.id}
                      className="flex items-center justify-between rounded-xl bg-ivory px-3.5 py-2 text-xs"
                    >
                      <span className="text-taupe">
                        {new Date(p.paidAt).toLocaleDateString('es-CR')} ·{' '}
                        {PAYMENT_METHOD_LABELS[p.paymentMethod]}
                      </span>
                      <span className="font-semibold text-emerald-700">
                        {formatCRC(p.amount)}
                      </span>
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
