import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Plus,
  Check,
  Edit3,
  XCircle,
  UserX,
  Wallet,
  Clock,
} from 'lucide-react';
import api, { getApiErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import {
  AppointmentItem,
  AppointmentStatus,
  ClientItem,
  ServiceItem,
} from '../types/salon';
import { Modal } from '../components/Modal';
import { ClientAutocomplete } from '../components/ClientAutocomplete';
import { AppointmentStatusBadge } from '../components/StatusBadge';
import { addDays, formatCRC, formatShortDate, getCostaRicaDateInput } from '../utils/format';

type ViewMode = 'day' | 'week' | 'month';

function getWeekRange(anchorDate: string) {
  const d = new Date(`${anchorDate}T12:00:00-06:00`);
  const day = d.getDay(); // 0=Dom..6=Sab
  const diffToMon = day === 0 ? -6 : 1 - day;
  const start = addDays(anchorDate, diffToMon);
  const end = addDays(start, 6);
  return { start, end };
}

function getMonthRange(anchorDate: string) {
  const [y, m] = anchorDate.split('-').map(Number);
  const start = `${y}-${String(m).padStart(2, '0')}-01`;
  const lastDay = new Date(y, m, 0).getDate();
  const end = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  return { start, end, year: y, month: m, lastDay };
}

export function AgendaPage() {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [viewMode, setViewMode] = useState<ViewMode>('day');
  const [selectedDate, setSelectedDate] = useState<string>(getCostaRicaDateInput());
  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Formulario corto de cita (4 pasos)
  const [formOpen, setFormOpen] = useState(false);
  const [editingAppointment, setEditingAppointment] = useState<AppointmentItem | null>(null);
  const [selectedClient, setSelectedClient] = useState<ClientItem | null>(null);
  const [selectedServiceIds, setSelectedServiceIds] = useState<number[]>([]);
  const [appointmentDate, setAppointmentDate] = useState<string>(getCostaRicaDateInput());
  const [startTime, setStartTime] = useState<string>('09:00');
  const [notes, setNotes] = useState<string>('');
  const [saving, setSaving] = useState(false);

  const range = useMemo(() => {
    if (viewMode === 'day') return { start: selectedDate, end: selectedDate };
    if (viewMode === 'week') return getWeekRange(selectedDate);
    const m = getMonthRange(selectedDate);
    return { start: m.start, end: m.end };
  }, [viewMode, selectedDate]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [aptRes, srvRes] = await Promise.all([
        api.get('/appointments', {
          params: { startDate: range.start, endDate: range.end },
        }),
        api.get('/services'),
      ]);
      setAppointments(aptRes.data.items || []);
      setServices(srvRes.data.items || []);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudo cargar la agenda.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [range.start, range.end, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateModal = useCallback(
    (dateOverride?: string) => {
      setEditingAppointment(null);
      setSelectedClient(null);
      setSelectedServiceIds([]);
      setAppointmentDate(dateOverride || selectedDate);
      setStartTime('09:00');
      setNotes('');
      setFormOpen(true);
    },
    [selectedDate]
  );

  // Abrir modal automáticamente si viene ?new=1 desde Accesos Rápidos
  useEffect(() => {
    if (searchParams.get('new') === '1') {
      openCreateModal();
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams, openCreateModal]);

  const openEditModal = (apt: AppointmentItem) => {
    setEditingAppointment(apt);
    setSelectedClient(
      apt.client
        ? {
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
          }
        : null
    );
    setSelectedServiceIds(
      (apt.appointmentServices || []).map((s) => s.serviceId).filter(Boolean)
    );
    setAppointmentDate(apt.appointmentDate);
    setStartTime(apt.startTime.slice(0, 5));
    setNotes(apt.notes || '');
    setFormOpen(true);
  };

  const toggleService = (serviceId: number) => {
    setSelectedServiceIds((prev) =>
      prev.includes(serviceId) ? prev.filter((id) => id !== serviceId) : [...prev, serviceId]
    );
  };

  const selectedSummary = useMemo(() => {
    const picked = services.filter((s) => selectedServiceIds.includes(s.id));
    const totalDuration = picked.reduce((acc, s) => acc + s.estimatedDurationMin, 0);
    const totalPrice = picked.reduce((acc, s) => acc + Number(s.defaultPrice), 0);
    return { picked, totalDuration, totalPrice };
  }, [services, selectedServiceIds]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient) {
      showToast('Paso 1: selecciona o crea una clienta.', 'error');
      return;
    }
    if (selectedServiceIds.length === 0) {
      showToast('Paso 2: selecciona al menos un servicio.', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        clientId: selectedClient.id,
        appointmentDate,
        startTime,
        serviceIds: selectedServiceIds,
        notes: notes.trim() || null,
      };
      if (editingAppointment) {
        await api.put(`/appointments/${editingAppointment.id}`, payload);
        showToast('Cita actualizada correctamente.');
      } else {
        await api.post('/appointments', payload);
        showToast('Cita agendada correctamente.');
      }
      setFormOpen(false);
      loadData();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudo guardar la cita.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (apt: AppointmentItem, status: AppointmentStatus) => {
    try {
      await api.patch(`/appointments/${apt.id}/status`, { status });
      showToast('Estado de la cita actualizado.');
      loadData();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudo cambiar el estado.'), 'error');
    }
  };

  const shiftPeriod = (direction: -1 | 1) => {
    if (viewMode === 'day') {
      setSelectedDate((prev) => addDays(prev, direction));
    } else if (viewMode === 'week') {
      setSelectedDate((prev) => addDays(prev, direction * 7));
    } else {
      const [y, m] = selectedDate.split('-').map(Number);
      const next = new Date(y, m - 1 + direction, 1);
      setSelectedDate(getCostaRicaDateInput(next));
    }
  };

  const weekDays = useMemo(() => {
    if (viewMode !== 'week') return [];
    const { start } = getWeekRange(selectedDate);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [viewMode, selectedDate]);

  const monthDays = useMemo(() => {
    if (viewMode !== 'month') return [];
    const { year, month, lastDay } = getMonthRange(selectedDate);
    return Array.from({ length: lastDay }, (_, i) => {
      const dayNum = String(i + 1).padStart(2, '0');
      return `${year}-${String(month).padStart(2, '0')}-${dayNum}`;
    });
  }, [viewMode, selectedDate]);

  const appointmentsByDate = useMemo(() => {
    const map = new Map<string, AppointmentItem[]>();
    for (const apt of appointments) {
      const list = map.get(apt.appointmentDate) || [];
      list.push(apt);
      map.set(apt.appointmentDate, list);
    }
    return map;
  }, [appointments]);

  const periodLabel = useMemo(() => {
    if (viewMode === 'day') return formatShortDate(selectedDate);
    if (viewMode === 'week') {
      const { start, end } = getWeekRange(selectedDate);
      return `${formatShortDate(start)} – ${formatShortDate(end)}`;
    }
    const d = new Date(`${selectedDate}T12:00:00-06:00`);
    return new Intl.DateTimeFormat('es-CR', {
      timeZone: 'America/Costa_Rica',
      month: 'long',
      year: 'numeric',
    }).format(d);
  }, [viewMode, selectedDate]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-serif-brand text-2xl font-semibold text-espresso">Agenda y citas</h1>
          <p className="text-sm text-taupe">
            Organiza tus citas por día, semana o mes sin choques de horario.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openCreateModal()}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-dustyrose-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-dustyrose-600"
        >
          <Plus className="h-4 w-4" />
          <span>Agendar cita</span>
        </button>
      </div>

      {/* Controles de calendario */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-nude bg-warmwhite p-4 shadow-soft">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => shiftPeriod(-1)}
            aria-label="Período anterior"
            className="rounded-xl border border-nude p-2 text-taupe hover:bg-beige"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(getCostaRicaDateInput())}
            className="rounded-xl border border-nude bg-ivory px-3 py-1.5 text-xs font-semibold text-espresso hover:bg-beige"
          >
            Hoy
          </button>
          <button
            type="button"
            onClick={() => shiftPeriod(1)}
            aria-label="Período siguiente"
            className="rounded-xl border border-nude p-2 text-taupe hover:bg-beige"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <span className="ml-2 text-sm font-semibold capitalize text-espresso">
            {periodLabel}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            className="rounded-xl border border-nude bg-ivory/60 px-3 py-1.5 text-xs text-espresso outline-none focus:border-dustyrose-400"
          />
          <div className="inline-flex rounded-xl border border-nude bg-ivory p-1">
            {(['day', 'week', 'month'] as ViewMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                  viewMode === mode
                    ? 'bg-dustyrose-500 text-white'
                    : 'text-taupe hover:text-espresso'
                }`}
              >
                {mode === 'day' ? 'Día' : mode === 'week' ? 'Semana' : 'Mes'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Vistas de Calendario */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-beige/60" />
          ))}
        </div>
      ) : viewMode === 'day' ? (
        appointments.length === 0 ? (
          <div className="rounded-3xl border border-nude bg-warmwhite p-8 text-center shadow-soft">
            <CalendarIcon className="mx-auto mb-2 h-8 w-8 text-dustyrose-400" />
            <p className="mb-3 text-sm text-taupe">
              No hay citas agendadas para el {formatShortDate(selectedDate)}.
            </p>
            <button
              type="button"
              onClick={() => openCreateModal(selectedDate)}
              className="inline-flex items-center gap-2 rounded-xl bg-dustyrose-500 px-4 py-2 text-sm font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              <span>Agendar cita para este día</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {appointments.map((apt) => {
              const isFinal = ['cancelled', 'no_show'].includes(apt.status);
              return (
                <div
                  key={apt.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-nude bg-warmwhite p-5 shadow-soft lg:flex-row lg:items-center"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-xl bg-beige px-2.5 py-1 text-xs font-bold text-espresso">
                        <Clock className="h-3.5 w-3.5 text-dustyrose-500" />
                        {apt.startTime.slice(0, 5)} – {apt.endTime.slice(0, 5)}
                      </span>
                      <AppointmentStatusBadge status={apt.status} />
                      {apt.transaction && (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                          Cobro registrado
                        </span>
                      )}
                    </div>
                    <h2 className="font-sans text-base font-semibold text-espresso">
                      {apt.client?.fullName || 'Clienta'}
                      {apt.client?.phone ? (
                        <span className="ml-2 text-xs font-normal text-taupe">
                          {apt.client.phone}
                        </span>
                      ) : null}
                    </h2>
                    <p className="text-xs text-taupe">
                      {(apt.appointmentServices || [])
                        .map((s) => `${s.serviceNameSnapshot} (${formatCRC(s.unitPrice)})`)
                        .join(' · ')}
                    </p>
                    {apt.notes && <p className="text-xs italic text-taupe">Nota: {apt.notes}</p>}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="mr-2 text-base font-bold text-espresso">
                      {formatCRC(apt.estimatedTotal)}
                    </span>

                    {apt.status === 'scheduled' && (
                      <button
                        type="button"
                        onClick={() => changeStatus(apt, 'confirmed')}
                        className="inline-flex items-center gap-1 rounded-xl border border-champagne-400/50 bg-champagne-100 px-3 py-1.5 text-xs font-semibold text-champagne-600 hover:bg-champagne-100/80"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Confirmar</span>
                      </button>
                    )}

                    {!isFinal && !apt.transaction && (
                      <button
                        type="button"
                        onClick={() => navigate(`/ingresos?appointmentId=${apt.id}`)}
                        className="inline-flex items-center gap-1 rounded-xl bg-dustyrose-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-dustyrose-600"
                      >
                        <Wallet className="h-3.5 w-3.5" />
                        <span>Completar y cobrar</span>
                      </button>
                    )}

                    {!isFinal && apt.status !== 'completed' && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(apt)}
                          className="inline-flex items-center gap-1 rounded-xl border border-nude px-3 py-1.5 text-xs font-medium text-espresso hover:bg-beige"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Editar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => changeStatus(apt, 'no_show')}
                          className="inline-flex items-center gap-1 rounded-xl border border-nude px-3 py-1.5 text-xs font-medium text-taupe hover:bg-beige"
                        >
                          <UserX className="h-3.5 w-3.5" />
                          <span>No asistió</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => changeStatus(apt, 'cancelled')}
                          className="inline-flex items-center gap-1 rounded-xl border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Cancelar</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : viewMode === 'week' ? (
        <div className="grid gap-3 md:grid-cols-7">
          {weekDays.map((dayStr) => {
            const list = appointmentsByDate.get(dayStr) || [];
            const isSelected = dayStr === selectedDate;
            return (
              <div
                key={dayStr}
                className={`rounded-2xl border bg-warmwhite p-3 shadow-soft ${
                  isSelected ? 'border-dustyrose-400' : 'border-nude'
                }`}
              >
                <div className="mb-2 flex items-center justify-between border-b border-nude/60 pb-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDate(dayStr);
                      setViewMode('day');
                    }}
                    className="text-left text-xs font-semibold text-espresso hover:text-dustyrose-600"
                  >
                    {new Intl.DateTimeFormat('es-CR', {
                      timeZone: 'America/Costa_Rica',
                      weekday: 'short',
                      day: 'numeric',
                    }).format(new Date(`${dayStr}T12:00:00-06:00`))}
                  </button>
                  <button
                    type="button"
                    onClick={() => openCreateModal(dayStr)}
                    className="rounded-lg p-1 text-dustyrose-500 hover:bg-beige"
                    title="Agendar aquí"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                {list.length === 0 ? (
                  <p className="text-[11px] text-taupe">Sin citas</p>
                ) : (
                  <ul className="space-y-1.5">
                    {list.map((apt) => (
                      <li
                        key={apt.id}
                        onClick={() => {
                          setSelectedDate(dayStr);
                          setViewMode('day');
                        }}
                        className="cursor-pointer rounded-xl bg-ivory p-2 text-[11px] transition hover:bg-beige"
                      >
                        <p className="font-bold text-dustyrose-600">
                          {apt.startTime.slice(0, 5)}
                        </p>
                        <p className="truncate font-semibold text-espresso">
                          {apt.client?.fullName}
                        </p>
                        <AppointmentStatusBadge status={apt.status} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
          {monthDays.map((dayStr) => {
            const list = (appointmentsByDate.get(dayStr) || []).filter(
              (a) => !['cancelled', 'no_show'].includes(a.status)
            );
            const dayNumber = dayStr.split('-')[2];
            return (
              <div
                key={dayStr}
                onClick={() => {
                  setSelectedDate(dayStr);
                  setViewMode('day');
                }}
                className={`cursor-pointer rounded-2xl border bg-warmwhite p-3 transition hover:border-dustyrose-400 ${
                  dayStr === selectedDate ? 'border-dustyrose-500 bg-dustyrose-50/40' : 'border-nude'
                }`}
              >
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-xs font-bold text-espresso">{Number(dayNumber)}</span>
                  {list.length > 0 && (
                    <span className="rounded-full bg-dustyrose-100 px-2 py-0.5 text-[10px] font-bold text-dustyrose-600">
                      {list.length} {list.length === 1 ? 'cita' : 'citas'}
                    </span>
                  )}
                </div>
                {list.slice(0, 2).map((a) => (
                  <p key={a.id} className="truncate text-[11px] text-taupe">
                    {a.startTime.slice(0, 5)} {a.client?.fullName}
                  </p>
                ))}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal corto de 4 pasos: Agendar o Editar Cita */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingAppointment ? 'Editar o reprogramar cita' : 'Agendar nueva cita'}
        subtitle="Completa los 4 pasos rápidos."
        maxWidth="xl"
      >
        <form onSubmit={handleSave} className="space-y-5">
          {/* Paso 1 */}
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-dustyrose-600">
              1. Clienta
            </p>
            <ClientAutocomplete
              selectedClient={selectedClient}
              onSelect={setSelectedClient}
              allowQuickCreate
            />
          </div>

          {/* Paso 2 */}
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-dustyrose-600">
              2. Servicios ({selectedServiceIds.length} seleccionados)
            </p>
            {services.length === 0 ? (
              <p className="rounded-xl bg-beige/60 p-3 text-xs text-taupe">
                Aún no tienes servicios en tu catálogo. Crea uno primero en la sección Servicios.
              </p>
            ) : (
              <div className="grid max-h-48 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                {services.map((srv) => {
                  const picked = selectedServiceIds.includes(srv.id);
                  return (
                    <button
                      key={srv.id}
                      type="button"
                      onClick={() => toggleService(srv.id)}
                      className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                        picked
                          ? 'border-dustyrose-500 bg-dustyrose-50 text-espresso'
                          : 'border-nude bg-ivory/50 text-taupe hover:bg-beige/60'
                      }`}
                    >
                      <span className="font-semibold text-espresso">{srv.name}</span>
                      <span className="shrink-0 font-medium text-dustyrose-600">
                        {formatCRC(srv.defaultPrice)} · {srv.estimatedDurationMin}m
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Paso 3 */}
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-dustyrose-600">
              3. Fecha y hora
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-espresso">Fecha</label>
                <input
                  type="date"
                  required
                  value={appointmentDate}
                  onChange={(e) => setAppointmentDate(e.target.value)}
                  className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso outline-none focus:border-dustyrose-400 focus:bg-warmwhite"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-espresso">
                  Hora de inicio
                </label>
                <input
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso outline-none focus:border-dustyrose-400 focus:bg-warmwhite"
                />
              </div>
            </div>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Observación breve (opcional)"
              className="mt-3 w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2 text-sm text-espresso outline-none focus:border-dustyrose-400 focus:bg-warmwhite"
            />
          </div>

          {/* Paso 4: Resumen y Confirmación */}
          <div className="flex flex-col justify-between gap-3 rounded-2xl bg-beige/60 p-4 sm:flex-row sm:items-center">
            <div className="text-xs text-espresso">
              <p>
                <strong>Duración estimada:</strong> {selectedSummary.totalDuration} min
              </p>
              <p>
                <strong>Total estimado:</strong> {formatCRC(selectedSummary.totalPrice)}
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
                {saving
                  ? 'Guardando...'
                  : editingAppointment
                  ? 'Guardar cambios'
                  : 'Confirmar cita'}
              </button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
