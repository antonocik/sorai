'use client';

import * as React from 'react';
import type { UserDTO } from '@sorai/shared';
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { api, setAuthListener } from '@/lib/api';
import { cn } from '@/lib/utils';

type ToastTone = 'success' | 'error' | 'info';
interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

const ToastContext = React.createContext<{ toast: (message: string, tone?: ToastTone) => void }>({
  toast: () => undefined,
});

export const useToast = () => React.useContext(ToastContext);

const AuthContext = React.createContext<{
  user: UserDTO | null;
  loading: boolean;
  login: (identifier: string, password: string) => Promise<UserDTO>;
  register: (input: {
    email: string;
    username: string;
    password: string;
    displayName: string;
  }) => Promise<UserDTO>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUser: (user: UserDTO | null) => void;
}>({
  user: null,
  loading: true,
  login: async () => {
    throw new Error('AuthProvider belum siap');
  },
  register: async () => {
    throw new Error('AuthProvider belum siap');
  },
  logout: async () => undefined,
  refreshUser: async () => undefined,
  setUser: () => undefined,
});

export const useAuth = () => React.useContext(AuthContext);

const ToastProvider = ({ children }: { children: React.ReactNode }) => {
  const [toasts, setToasts] = React.useState<ToastItem[]>([]);

  const toast = React.useCallback((message: string, tone: ToastTone = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((current) => [...current, { id, message, tone }]);
    setTimeout(() => {
      setToasts((current) => current.filter((item) => item.id !== id));
    }, 4200);
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="pointer-events-none fixed bottom-20 right-4 z-[100] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2 lg:bottom-6">
        {toasts.map((item) => (
          <div
            key={item.id}
            className={cn(
              'animate-rise pointer-events-auto flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm shadow-xl backdrop-blur',
              item.tone === 'success' && 'border-emerald-500/30 bg-emerald-500/15 text-emerald-200',
              item.tone === 'error' && 'border-red-500/30 bg-red-500/15 text-red-200',
              item.tone === 'info' && 'border-border bg-popover/95 text-foreground',
            )}
          >
            {item.tone === 'success' ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : null}
            {item.tone === 'error' ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> : null}
            {item.tone === 'info' ? <Info className="mt-0.5 h-4 w-4 shrink-0" /> : null}
            <span>{item.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};

const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = React.useState<UserDTO | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    setAuthListener(setUser);
    let cancelled = false;
    api
      .restoreSession()
      .then((restored) => {
        if (!cancelled) setUser(restored);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const login = React.useCallback(async (identifier: string, password: string) => {
    const result = await api.login({ identifier, password, device: 'Sorai Web' });
    setUser(result.user);
    return result.user;
  }, []);

  const register = React.useCallback(
    async (input: { email: string; username: string; password: string; displayName: string }) => {
      const result = await api.register(input);
      setUser(result.user);
      return result.user;
    },
    [],
  );

  const logout = React.useCallback(async () => {
    await api.logout();
    setUser(null);
  }, []);

  const refreshUser = React.useCallback(async () => {
    const fresh = await api.me();
    setUser(fresh);
  }, []);

  const value = React.useMemo(
    () => ({ user, loading, login, register, logout, refreshUser, setUser }),
    [user, loading, login, register, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const Providers = ({ children }: { children: React.ReactNode }) => (
  <AuthProvider>
    <ToastProvider>{children}</ToastProvider>
  </AuthProvider>
);
