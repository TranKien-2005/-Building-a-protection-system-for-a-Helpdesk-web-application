import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from '@/layouts/AppLayout';
import { GuestOnly, RequireAuth, RequireRole } from '@/layouts/Guards';
import { AdminAuditPage } from '@/pages/AdminAuditPage';
import { AdminCatalogPage } from '@/pages/AdminCatalogPage';
import { AdminUsersPage } from '@/pages/AdminUsersPage';
import { ForgotPasswordPage, LoginPage, ResetPasswordPage } from '@/pages/AuthPages';
import { DashboardPage } from '@/pages/DashboardPage';
import { ForbiddenPage, NotFoundPage } from '@/pages/ErrorPages';
import { NewTicketPage } from '@/pages/NewTicketPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { TicketDetailPage } from '@/pages/TicketDetailPage';
import { TicketsPage } from '@/pages/TicketsPage';

const admin = (el: React.ReactNode) => <RequireRole roles={['admin']}>{el}</RequireRole>;

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<GuestOnly><LoginPage /></GuestOnly>} />
      <Route path="/forgot-password" element={<GuestOnly><ForgotPasswordPage /></GuestOnly>} />
      <Route path="/reset-password" element={<GuestOnly><ResetPasswordPage /></GuestOnly>} />

      <Route element={<RequireAuth />}>
        <Route element={<AppLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="my-tickets" element={<TicketsPage scope="mine" />} />
          <Route path="tickets" element={<RequireRole roles={['agent', 'admin']}><TicketsPage scope="all" /></RequireRole>} />
          <Route path="tickets/new" element={<NewTicketPage />} />
          <Route path="tickets/:id" element={<TicketDetailPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="admin" element={<Navigate to="/admin/users" replace />} />
          <Route path="admin/users" element={admin(<AdminUsersPage />)} />
          <Route path="admin/catalog" element={admin(<AdminCatalogPage />)} />
          <Route path="admin/audit" element={admin(<AdminAuditPage />)} />
          <Route path="403" element={<ForbiddenPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  );
}
