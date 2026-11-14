import * as Menu from '@radix-ui/react-dropdown-menu';
import {
  Bell,
  CheckCircle2,
  ChevronsLeft,
  ChevronsRight,
  FolderTree,
  Inbox,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu as MenuIcon,
  Moon,
  Plus,
  ScrollText,
  Search,
  Sun,
  UserCircle,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useDashboard } from '@/api/hooks';
import { Brand } from '@/components/Brand';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/ui/card';
import { PriorityBadge } from '@/components/Badges';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';
import { ROLE_LABEL } from '@/lib/constants';
import { cn, timeAgo } from '@/lib/utils';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

function useNav(): { main: NavItem[]; admin: NavItem[] } {
  const { user } = useAuth();
  const staff = user?.role !== 'employee';
  const main: NavItem[] = [
    { to: '/', label: 'Tổng quan', icon: LayoutDashboard, end: true },
    { to: '/my-tickets', label: 'Ticket của tôi', icon: Inbox },
    ...(staff ? [{ to: '/tickets', label: 'Tất cả ticket', icon: ListChecks }] : []),
  ];
  const admin: NavItem[] =
    user?.role === 'admin'
      ? [
          { to: '/admin/users', label: 'Người dùng', icon: Users },
          { to: '/admin/catalog', label: 'Phòng ban & danh mục', icon: FolderTree },
          { to: '/admin/audit', label: 'Nhật ký kiểm toán', icon: ScrollText },
        ]
      : [];
  return { main, admin };
}

function NavList({ items, collapsed, onNavigate }: { items: NavItem[]; collapsed: boolean; onNavigate?: () => void }) {
  return (
    <ul className="space-y-1">
      {items.map(({ to, label, icon: Icon, end }) => (
        <li key={to}>
          <NavLink
            to={to}
            end={end}
            title={collapsed ? label : undefined}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'group flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors duration-150',
                collapsed && 'justify-center px-0',
                isActive ? 'bg-primary-soft/70 text-brand' : 'text-muted hover:bg-subtle hover:text-foreground',
              )
            }
          >
            <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
            <span className={cn(collapsed && 'sr-only')}>{label}</span>
          </NavLink>
        </li>
      ))}
    </ul>
  );
}

function SidebarContent({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const { main, admin } = useNav();
  return (
    <>
      <div className={cn('flex h-16 items-center px-4', collapsed && 'justify-center px-0')}>
        <Brand compact={collapsed} />
      </div>
      <div className={cn('px-3 pb-2', collapsed && 'px-2')}>
        <Link
          to="/tickets/new"
          onClick={onNavigate}
          title={collapsed ? 'Tạo ticket' : undefined}
          className={cn(
            'flex h-10 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-medium text-white shadow-sm transition-colors hover:bg-primary-hover',
          )}
        >
          <Plus className="h-4 w-4" aria-hidden />
          <span className={cn(collapsed && 'sr-only')}>Tạo ticket</span>
        </Link>
      </div>
      <nav aria-label="Điều hướng chính" className={cn('flex-1 space-y-6 overflow-y-auto px-3 py-3', collapsed && 'px-2')}>
        <NavList items={main} collapsed={collapsed} onNavigate={onNavigate} />
        {admin.length > 0 && (
          <div>
            <p className={cn('mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted', collapsed && 'sr-only')}>Quản trị</p>
            <NavList items={admin} collapsed={collapsed} onNavigate={onNavigate} />
          </div>
        )}
      </nav>
    </>
  );
}

function Notifications() {
  const { data } = useDashboard();
  const items = data?.dueSoon ?? [];
  return (
    <Menu.Root>
      <Menu.Trigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={`Thông báo${items.length ? `, ${items.length} ticket sắp quá hạn` : ''}`}>
          <Bell className="h-[18px] w-[18px]" />
          {items.length > 0 && <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-surface" aria-hidden />}
        </Button>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align="end" sideOffset={8} className="z-50 w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-line bg-surface p-2 shadow-pop data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95">
          <p className="px-3 py-2 text-sm font-semibold">Sắp quá hạn SLA</p>
          {items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-8 text-center text-sm text-muted">
              <CheckCircle2 className="h-8 w-8 text-green-600" aria-hidden />
              Không có ticket nào sắp quá hạn. Làm tốt lắm!
            </div>
          ) : (
            items.slice(0, 6).map((t) => (
              <Menu.Item key={t.id} asChild>
                <Link to={`/tickets/${t.id}`} className="block rounded-xl px-3 py-2.5 outline-none data-[highlighted]:bg-subtle">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-muted">{t.code}</span>
                    <PriorityBadge priority={t.priority} />
                  </div>
                  <p className="mt-1 truncate text-sm font-medium">{t.title}</p>
                  <p className="text-xs text-muted">Hạn {timeAgo(t.dueAt)}</p>
                </Link>
              </Menu.Item>
            ))
          )}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

function UserMenu() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  if (!user) return null;
  return (
    <Menu.Root>
      <Menu.Trigger className="flex items-center gap-2 rounded-full p-1 transition-colors hover:bg-subtle" aria-label="Menu tài khoản">
        <Avatar name={user.fullName} />
        <span className="hidden pr-2 text-left leading-tight lg:block">
          <span className="block max-w-[10rem] truncate text-[13px] font-medium">{user.fullName}</span>
          <span className="block text-[11px] text-muted">{ROLE_LABEL[user.role]}</span>
        </span>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align="end" sideOffset={8} className="z-50 w-60 rounded-2xl border border-line bg-surface p-1.5 shadow-pop data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95">
          <div className="px-3 py-2.5">
            <p className="truncate text-sm font-semibold">{user.fullName}</p>
            <p className="truncate text-xs text-muted">{user.email}</p>
          </div>
          <Menu.Separator className="my-1 h-px bg-line" />
          <Menu.Item onSelect={() => navigate('/profile')} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm outline-none data-[highlighted]:bg-subtle">
            <UserCircle className="h-4 w-4" aria-hidden /> Hồ sơ cá nhân
          </Menu.Item>
          <Menu.Item onSelect={logout} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-red-600 outline-none data-[highlighted]:bg-red-50 dark:text-red-400 dark:data-[highlighted]:bg-red-500/10">
            <LogOut className="h-4 w-4" aria-hidden /> Đăng xuất
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

export function AppLayout() {
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('itdesk-sidebar') === 'collapsed';
    } catch {
      return false;
    }
  });
  const [drawer, setDrawer] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem('itdesk-sidebar', collapsed ? 'collapsed' : 'open');
    } catch {
      /* bỏ qua */
    }
  }, [collapsed]);

  useEffect(() => setDrawer(false), [location.pathname]);
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDrawer(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawer]);

  const submitSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = search.trim();
    navigate(q ? `/tickets?q=${encodeURIComponent(q)}` : '/tickets');
    setSearch('');
  };

  return (
    <div className="min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-xl focus:bg-primary focus:px-4 focus:py-2 focus:text-white">
        Chuyển đến nội dung chính
      </a>

      {/* Sidebar desktop */}
      <aside className={cn('fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-line bg-surface transition-[width] duration-200 lg:flex', collapsed ? 'w-[4.5rem]' : 'w-64')}>
        <SidebarContent collapsed={collapsed} />
        <div className="border-t border-line p-3">
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
            className={cn('flex h-9 w-full items-center gap-2 rounded-xl px-3 text-[13px] text-muted transition-colors hover:bg-subtle hover:text-foreground', collapsed && 'justify-center px-0')}
          >
            {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
            <span className={cn(collapsed && 'sr-only')}>Thu gọn</span>
          </button>
        </div>
      </aside>

      {/* Sidebar mobile */}
      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-950/50 animate-in fade-in-0" onClick={() => setDrawer(false)} aria-hidden />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-surface shadow-pop animate-in slide-in-from-left duration-200" role="dialog" aria-modal="true" aria-label="Điều hướng">
            <Button variant="ghost" size="icon" className="absolute right-2 top-3 h-8 w-8" onClick={() => setDrawer(false)} aria-label="Đóng menu">
              <X className="h-4 w-4" />
            </Button>
            <SidebarContent collapsed={false} onNavigate={() => setDrawer(false)} />
          </aside>
        </div>
      )}

      <div className={cn('transition-[padding] duration-200', collapsed ? 'lg:pl-[4.5rem]' : 'lg:pl-64')}>
        <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b border-line bg-surface/85 px-4 backdrop-blur sm:gap-3 sm:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setDrawer(true)} aria-label="Mở menu">
            <MenuIcon className="h-5 w-5" />
          </Button>
          <form onSubmit={submitSearch} role="search" className="relative max-w-md flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm ticket nhanh…"
              aria-label="Tìm ticket nhanh"
              className="h-10 w-full rounded-xl border border-transparent bg-subtle pl-10 pr-3 text-sm transition-colors placeholder:text-muted/80 focus:border-line focus:bg-surface"
            />
          </form>
          <div className="ml-auto flex items-center gap-1">
            <Notifications />
            <Button variant="ghost" size="icon" onClick={toggle} aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}>
              {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            </Button>
            <UserMenu />
          </div>
        </header>
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[90rem] px-4 py-6 outline-none sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

