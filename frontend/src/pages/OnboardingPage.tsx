import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api, { getApiErrorMessage } from '../services/api';
import { BrandMark } from '../components/BrandMark';
import { DAY_LABELS } from '../utils/format';

const ALL_DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

export function OnboardingPage() {
  const { settings, updateLocalSettings } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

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
  const [saving, setSaving] = useState(false);

  const toggleDay = (day: string) => {
    setWorkingDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const parsedDays = reminderDaysText
        .split(',')
        .map((n) => Number(n.trim()))
        .filter((n) => Number.isInteger(n) && n >= 1 && n <= 90);

      const res = await api.put('/settings', {
        businessName: businessName.trim() || "Nury's Salon",
        phone: phone.trim() || null,
        address: address.trim() || null,
        businessHours: { open: openTime, close: closeTime },
        workingDays,
        reminderDays: parsedDays.length > 0 ? parsedDays : [1, 3, 7],
        onboardingCompleted: true,
      });

      updateLocalSettings(res.data.settings);
      showToast('Configuración inicial guardada.');
      navigate('/');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudo guardar la configuración.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSkipForNow = async () => {
    setSaving(true);
    try {
      const res = await api.put('/settings', { onboardingCompleted: true });
      updateLocalSettings(res.data.settings);
      navigate('/');
    } catch {
      navigate('/');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-ivory px-4 py-8">
      <div className="w-full max-w-xl overflow-hidden rounded-3xl border border-stonegray bg-warmwhite shadow-soft">
        <div className="flex items-center justify-between gap-4 border-b border-crimson-500/40 bg-obsidian px-6 py-5 text-ivory">
          <BrandMark theme="dark" />
          <span className="rounded-full bg-crimson-500/20 px-3 py-1 text-xs font-semibold text-crimson-400 ring-1 ring-crimson-500/40">
            Moneda: CRC (₡)
          </span>
        </div>

        <div className="p-6 sm:p-8">
          <h1 className="font-serif-brand mb-1 text-2xl font-semibold text-charcoal">
            Personaliza tu salón
          </h1>
        <p className="mb-6 text-sm text-taupe">
          Completa solo los datos que tengas a mano hoy. Podrás cambiarlos en cualquier momento desde
          Ajustes.
        </p>

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-espresso">
              Nombre comercial
            </label>
            <input
              type="text"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso outline-none focus:border-dustyrose-400 focus:bg-warmwhite"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-espresso">
                Teléfono del salón (opcional)
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Ej. 8888-8888"
                className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso outline-none focus:border-dustyrose-400 focus:bg-warmwhite"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-espresso">
                Dirección (opcional)
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Ej. Heredia Centro"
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
            <label className="mb-2 block text-sm font-medium text-espresso">Días de trabajo</label>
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

          <div>
            <label className="mb-1.5 block text-sm font-medium text-espresso">
              Días para recordatorios de pago (separados por coma)
            </label>
            <input
              type="text"
              value={reminderDaysText}
              onChange={(e) => setReminderDaysText(e.target.value)}
              placeholder="1, 3, 7"
              className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso outline-none focus:border-dustyrose-400 focus:bg-warmwhite"
            />
          </div>

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-between">
            <button
              type="button"
              disabled={saving}
              onClick={handleSkipForNow}
              className="rounded-xl border border-nude px-4 py-2.5 text-sm font-medium text-taupe transition hover:bg-beige"
            >
              Completar después
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-dustyrose-500 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-dustyrose-600 disabled:opacity-60"
            >
              {saving ? 'Guardando...' : 'Guardar y entrar al salón'}
            </button>
          </div>
        </form>
        </div>
      </div>
    </div>
  );
}
