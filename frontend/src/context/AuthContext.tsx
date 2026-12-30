import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api, { TOKEN_STORAGE_KEY } from '../services/api';

export interface UserProfile {
  id: number;
  fullName: string;
  email: string;
  role: 'admin' | 'staff';
  isActive: boolean;
}

export interface BusinessSettings {
  id: number;
  businessName: string;
  logoUrl: string | null;
  phone: string | null;
  address: string | null;
  businessHours: { open: string; close: string } | null;
  workingDays: string[] | null;
  currency: 'CRC';
  timezone: 'America/Costa_Rica';
  reminderDays: number[];
  reminderRepeatDays: number;
  notificationScheduleTime?: string;
  notificationPreferences?: {
    paymentReminders?: boolean;
    upcomingAppointments?: boolean;
    tomorrowAppointments?: boolean;
    expenseAlerts?: boolean;
  } | null;
  whatsappEnabled: boolean;
  onboardingCompleted: boolean;
}

interface AuthContextValue {
  user: UserProfile | null;
  settings: BusinessSettings | null;
  hasAdmin: boolean | null;
  loading: boolean;
  connectionError: string | null;
  refreshSession: () => Promise<void>;
  registerInitialAdmin: (payload: {
    fullName: string;
    email: string;
    password: string;
  }) => Promise<void>;
  login: (payload: { email: string; password: string }) => Promise<void>;
  logout: () => Promise<void>;
  updateLocalSettings: (next: BusinessSettings) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [settings, setSettings] = useState<BusinessSettings | null>(null);
  const [hasAdmin, setHasAdmin] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  const refreshSession = useCallback(async () => {
    setLoading(true);
    setConnectionError(null);
    try {
      const statusRes = await api.get('/auth/setup-status');
      setHasAdmin(Boolean(statusRes.data.hasAdmin));

      const token = localStorage.getItem(TOKEN_STORAGE_KEY);
      if (token && statusRes.data.hasAdmin) {
        try {
          const meRes = await api.get('/auth/me');
          setUser(meRes.data.user);
          setSettings(meRes.data.settings);
        } catch {
          localStorage.removeItem(TOKEN_STORAGE_KEY);
          setUser(null);
          setSettings(null);
        }
      } else {
        setUser(null);
        setSettings(null);
      }
    } catch {
      setConnectionError(
        'No se pudo conectar con el servidor de Nury\'s Salon. Verifica que la base de datos y el backend estén iniciados e intenta de nuevo.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const registerInitialAdmin = useCallback(
    async (payload: { fullName: string; email: string; password: string }) => {
      const res = await api.post('/auth/register-admin', payload);
      localStorage.setItem(TOKEN_STORAGE_KEY, res.data.token);
      setHasAdmin(true);
      setUser(res.data.user);
      setSettings(res.data.settings);
    },
    []
  );

  const login = useCallback(async (payload: { email: string; password: string }) => {
    const res = await api.post('/auth/login', payload);
    localStorage.setItem(TOKEN_STORAGE_KEY, res.data.token);
    setHasAdmin(true);
    setUser(res.data.user);
    setSettings(res.data.settings);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Ignorar si el token ya expiró
    }
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setUser(null);
  }, []);

  const updateLocalSettings = useCallback((next: BusinessSettings) => {
    setSettings(next);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        settings,
        hasAdmin,
        loading,
        connectionError,
        refreshSession,
        registerInitialAdmin,
        login,
        logout,
        updateLocalSettings,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe utilizarse dentro de AuthProvider');
  }
  return ctx;
}
