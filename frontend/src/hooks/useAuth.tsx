import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, tokenStore, UNAUTHORIZED_EVENT } from '@/api/client';
import type { Role, User } from '@/api/types';

interface AuthState {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  logout: () => void;
  hasRole: (...roles: Role[]) => boolean;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(() => Boolean(tokenStore.get()));

  // Khôi phục phiên từ sessionStorage
  useEffect(() => {
    if (!tokenStore.get()) return;
    api
      .get<{ data: User }>('/auth/me')
      .then((r) => setUser(r.data))
      .catch(() => tokenStore.clear())
      .finally(() => setLoading(false));
  }, []);

  // 401 từ bất kỳ request nào: về trạng thái chưa đăng nhập (route guard sẽ chuyển sang /login)
  useEffect(() => {
    const onExpired = () => {
      setUser(null);
      qc.clear();
      toast.error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onExpired);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onExpired);
  }, [qc]);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await api.post<{ data: { token: string; user: User } }>('/auth/login', { email, password });
      tokenStore.set(res.data.token);
      qc.clear();
      setUser(res.data.user);
      return res.data.user;
    },
    [qc],
  );

  const logout = useCallback(() => {
    tokenStore.clear();
    qc.clear();
    setUser(null);
  }, [qc]);

  const value = useMemo<AuthState>(
    () => ({ user, loading, login, logout, hasRole: (...roles) => !!user && roles.includes(user.role) }),
    [user, loading, login, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth phải nằm trong AuthProvider');
  return ctx;
}
