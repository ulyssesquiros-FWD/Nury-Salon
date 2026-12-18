import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getApiErrorMessage } from '../services/api';
import { BrandMark } from '../components/BrandMark';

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
      showToast('Bienvenida a Nury\'s Salon.');
      navigate('/');
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo iniciar sesión. Verifica tus datos.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-ivory px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-nude bg-warmwhite p-7 shadow-soft sm:p-8">
        <div className="mb-6">
          <BrandMark />
        </div>

        <h1 className="font-serif-brand mb-1 text-2xl font-semibold text-espresso">
          Bienvenida de nuevo
        </h1>
        <p className="mb-6 text-sm text-taupe">
          Ingresa con tu correo y contraseña para administrar tu salón.
        </p>

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-espresso">
              Correo electrónico
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tu@correo.com"
              className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso outline-none transition focus:border-dustyrose-400 focus:bg-warmwhite"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-espresso">
              Contraseña
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Tu contraseña"
              className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso outline-none transition focus:border-dustyrose-400 focus:bg-warmwhite"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-dustyrose-500 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-dustyrose-600 disabled:opacity-60"
          >
            {submitting ? 'Ingresando...' : 'Iniciar sesión'}
          </button>
        </form>
      </div>
    </div>
  );
}
