import * as React from 'react';
import type { UserDTO } from '@sorai/shared';
import { api, hydrateAuth } from './api';

interface AuthState {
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
}

const AuthContext = React.createContext<AuthState>({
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
});

export const useAuth = () => React.useContext(AuthContext);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = React.useState<UserDTO | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let active = true;
    void (async () => {
      await hydrateAuth();
      const restored = await api.restoreSession().catch(() => null);
      if (active) {
        setUser(restored);
        setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const login = React.useCallback(async (identifier: string, password: string) => {
    const result = await api.login({ identifier, password, device: 'Sorai Mobile' });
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
    () => ({ user, loading, login, register, logout, refreshUser }),
    [user, loading, login, register, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
