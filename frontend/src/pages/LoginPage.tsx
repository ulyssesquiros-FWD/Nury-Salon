import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getApiErrorMessage } from '../services/api';
import logoWelcome from '../assets/brand/logo-welcome.jpg';

export function LoginPage() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      await login({ email, password });
      showToast("Bienvenida a Nury's Salon.");
      navigate('/');
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo iniciar sesión. Verifica tus datos.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-ivory px-4 py-8">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-stonegray bg-warmwhite shadow-soft">
        {/* Cabecera oficial Black, Ivory & Red Beauty */}
        <div className="flex items-center gap-4 border-b border-crimson-500/40 bg-obsidian px-6 py-6 text-ivory">
          <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-obsidian ring-1 ring-crimson-500/40">
            <img
              src={logoWelcome}
              alt="Nury's Salon — Identidad oficial"
              className="h-full w-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-crimson-400">
              Gestión Inteligente
            </p>
            <h1 className="font-serif-brand text-2xl font-semibold leading-tight text-ivory">
              Nury&apos;s Salon
            </h1>
            <p className="mt-1 text-xs text-stonegray/80">
              Control de citas, ingresos y Nury AI en un solo lugar.
            </p>
          </div>
        </div>

        <div className="p-6 sm:p-8">
          <h2 className="font-serif-brand mb-1 text-xl font-semibold text-charcoal">
            Bienvenida de nuevo
          </h2>
          <p className="mb-5 text-sm text-mutedgray">
            Ingresa con tu correo y contraseña para administrar tu salón.
          </p>

          {error && (
            <div className="mb-4 rounded-xl border border-crimson-500/30 bg-crimson-50 px-4 py-3 text-sm text-crimson-600">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-charcoal">
                Correo electrónico
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@correo.com"
                className="w-full rounded-xl border border-stonegray bg-ivory/70 px-4 py-3 text-sm text-charcoal outline-none transition focus:border-crimson-500 focus:bg-warmwhite"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-charcoal">
                Contraseña
              </label>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Tu contraseña"
                className="w-full rounded-xl border border-stonegray bg-ivory/70 px-4 py-3 text-sm text-charcoal outline-none transition focus:border-crimson-500 focus:bg-warmwhite"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-crimson-500 px-4 py-3.5 text-sm font-semibold text-white shadow-brand transition hover:bg-crimson-600 disabled:opacity-60"
            >
              {submitting ? 'Ingresando...' : 'Iniciar sesión'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
