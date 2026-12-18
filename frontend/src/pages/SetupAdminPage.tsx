import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getApiErrorMessage } from '../services/api';
import { BrandMark } from '../components/BrandMark';

export function SetupAdminPage() {
  const { registerInitialAdmin } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setSubmitting(true);
    try {
      await registerInitialAdmin({ fullName, email, password });
      showToast('Cuenta administradora creada correctamente.');
      navigate('/configuracion-inicial');
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo crear la cuenta administradora.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-ivory px-4 py-8">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-stonegray bg-warmwhite shadow-soft">
        <div className="border-b border-crimson-500/40 bg-obsidian px-6 py-5 text-ivory">
          <BrandMark theme="dark" />
        </div>

        <div className="p-6 sm:p-8">
          <div className="mb-6 rounded-2xl border border-stonegray bg-ivory p-4">
          <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-espresso">
            <ShieldCheck className="h-4 w-4 text-dustyrose-500" />
            <span>Configuración inicial segura</span>
          </div>
          <p className="text-xs leading-relaxed text-taupe">
            Crea la primera cuenta administradora para comenzar a usar Nury&apos;s Salon. Solo se
            permite crear esta cuenta una vez desde el asistente inicial.
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-espresso">
              Nombre completo
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Ej. Nury Morales"
              className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso outline-none transition focus:border-dustyrose-400 focus:bg-warmwhite"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-espresso">
              Correo electrónico
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nury@tusalon.com"
              className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso outline-none transition focus:border-dustyrose-400 focus:bg-warmwhite"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-espresso">
              Contraseña (mínimo 8 caracteres)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Crea una contraseña segura"
              className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso outline-none transition focus:border-dustyrose-400 focus:bg-warmwhite"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-espresso">
              Confirmar contraseña
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repite la contraseña"
              className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso outline-none transition focus:border-dustyrose-400 focus:bg-warmwhite"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-dustyrose-500 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-dustyrose-600 disabled:opacity-60"
          >
            {submitting ? 'Creando cuenta...' : 'Crear cuenta y continuar'}
          </button>
        </form>
        </div>
      </div>
    </div>
  );
}
