import { Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import type { Role } from '@/api/types';
import { useAuth } from '@/hooks/useAuth';
import { ForbiddenPage } from '@/pages/ErrorPages';

export function FullScreenLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center" role="status" aria-label="Đang tải">
      <Loader2 className="h-8 w-8 animate-spin text-brand" />
    </div>
  );
}

/** Chưa đăng nhập thì chuyển về /login và nhớ trang đang xem. */
export function RequireAuth() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullScreenLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <Outlet />;
}

/** Đã đăng nhập thì không vào lại trang đăng nhập. */
export function GuestOnly({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  return user ? <Navigate to="/" replace /> : <>{children}</>;
}

/** Chặn theo vai trò: hiển thị trang 403 thay vì trang trống. */
export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user } = useAuth();
  return user && roles.includes(user.role) ? <>{children}</> : <ForbiddenPage />;
}
