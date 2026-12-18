import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api, { getApiErrorMessage } from '../services/api';
import { DAY_LABELS } from '../utils/format';

const ALL_DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

export function SettingsPage() {
  const { settings, updateLocalSettings } = useAuth();
  const { showToast } = useToast();

  const [businessName, setBusinessName] = useState(settings?.businessName || "Nury's Salon");
  const [phone, setPhone] = useState(settings?.phone || '');
  const [address, setAddress] = useState(settings?.address || '');
  const [openTime, setOpenTime] = useState(settings?.businessHours?.open || '08:00');
  const [closeTime, setCloseTime] = useState(settings?.businessHours?.close || '18:00');
  const [workingDays, setWorkingDays] = useState<string[]>(
    settings?.workingDays || ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
  );
  const [reminderDaysText, setReminderDaysText] = useState(
    (settings?.reminderDays || [1, 3, 7]).join(', ')
  );
  const [reminderRepeatDays, setReminderRepeatDays] = useState(
    String(settings?.reminderRepeatDays || 7)
  );
  const [notificationScheduleTime, setNotificationScheduleTime] = useState(
    settings?.notificationScheduleTime || '08:00'
  );
  const [notifPrefs, setNotifPrefs] = useState({
    paymentReminders: settings?.notificationPreferences?.paymentReminders ?? true,
    tomorrowAppointments: settings?.notificationPreferences?.tomorrowAppointments ?? true,
    upcomingAppointments: settings?.notificationPreferences?.upcomingAppointments ?? true,
    expenseAlerts: settings?.notificationPreferences?.expenseAlerts ?? true,
  });
  const [saving, setSaving] = useState(false);

  const toggleDay = (day: string) => {
    setWorkingDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const parsedDays = reminderDaysText
        .split(',')
        .map((n) => Number(n.trim()))
        .filter((n) => Number.isInteger(n) && n >= 1 && n <= 90);

      const res = await api.put('/settings', {
        businessName: businessName.trim(),
        phone: phone.trim() || null,
        address: address.trim() || null,
        businessHours: { open: openTime, close: closeTime },
        workingDays,
        reminderDays: parsedDays.length > 0 ? parsedDays : [1, 3, 7],
        reminderRepeatDays: Math.max(1, Number(reminderRepeatDays) || 7),
        notificationScheduleTime,
        notificationPreferences: notifPrefs,
      });

      updateLocalSettings(res.data.settings);
      showToast('Configuración del salón actualizada correctamente.');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudo actualizar la configuración.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="font-serif-brand text-2xl font-semibold text-espresso">
          Configuración del salón
        </h1>
        <p className="text-sm text-taupe">
          Administra los datos generales, horarios y recordatorios de {settings?.businessName}.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-3xl border border-nude bg-warmwhite p-6 shadow-soft"
      >
        <div>
          <label className="mb-1.5 block text-sm font-medium text-espresso">
            Nombre comercial
          </label>
          <input
            type="text"
            required
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso outline-none focus:border-dustyrose-400 focus:bg-warmwhite"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-espresso">Teléfono</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Ej. 8888-8888"
              className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso outline-none focus:border-dustyrose-400 focus:bg-warmwhite"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-espresso">Dirección</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Dirección del salón"
              className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso outline-none focus:border-dustyrose-400 focus:bg-warmwhite"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-espresso">
              Hora de apertura
            </label>
            <input
              type="time"
              value={openTime}
              onChange={(e) => setOpenTime(e.target.value)}
              className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso outline-none focus:border-dustyrose-400 focus:bg-warmwhite"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-espresso">
              Hora de cierre
            </label>
            <input
              type="time"
              value={closeTime}
              onChange={(e) => setCloseTime(e.target.value)}
              className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso outline-none focus:border-dustyrose-400 focus:bg-warmwhite"
            />
          </div>
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-espresso">Días laborales</label>
          <div className="flex flex-wrap gap-2">
            {ALL_DAYS.map((day) => {
              const active = workingDays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => toggleDay(day)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'bg-dustyrose-500 text-white'
                      : 'border border-nude bg-ivory text-taupe hover:bg-beige'
                  }`}
                >
                  {DAY_LABELS[day]}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-espresso">
              Días iniciales de recordatorio
            </label>
            <input
              type="text"
              value={reminderDaysText}
              onChange={(e) => setReminderDaysText(e.target.value)}
              className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso outline-none focus:border-dustyrose-400 focus:bg-warmwhite"
            />
            <p className="mt-1 text-xs text-taupe">Ejemplo: 1, 3, 7 días tras el servicio.</p>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-espresso">
              Seguimiento posterior cada (días)
            </label>
            <input
              type="number"
              min="1"
              max="60"
              value={reminderRepeatDays}
              onChange={(e) => setReminderRepeatDays(e.target.value)}
              className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso outline-none focus:border-dustyrose-400 focus:bg-warmwhite"
            />
            <p className="mt-1 text-xs text-taupe">Por defecto cada 7 días.</p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-espresso">
              Horario de generación de notificaciones
            </label>
            <input
              type="time"
              value={notificationScheduleTime}
              onChange={(e) => setNotificationScheduleTime(e.target.value)}
              className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso outline-none focus:border-dustyrose-400 focus:bg-warmwhite"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-espresso">
              Tipos de avisos internos
            </label>
            {(
              [
                ['paymentReminders', 'Recordatorios de pago'],
                ['tomorrowAppointments', 'Resumen de citas de mañana'],
                ['upcomingAppointments', 'Citas sin confirmar'],
                ['expenseAlerts', 'Pagos pendientes a proveedores'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex cursor-pointer items-center gap-2 text-xs text-espresso">
                <input
                  type="checkbox"
                  checked={notifPrefs[key]}
                  onChange={(e) =>
                    setNotifPrefs((prev) => ({ ...prev, [key]: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-nude text-dustyrose-500"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl bg-beige/60 px-4 py-3 text-xs text-taupe">
          <span>Moneda oficial: CRC (₡)</span>
          <span>Zona horaria: America/Costa_Rica</span>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-dustyrose-500 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-dustyrose-600 disabled:opacity-60"
          >
            {saving ? 'Guardando...' : 'Guardar cambios'}
          </button>
        </div>
      </form>
    </div>
  );
}
