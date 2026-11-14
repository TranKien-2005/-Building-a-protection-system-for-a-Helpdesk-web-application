import { zodResolver } from '@hookform/resolvers/zod';
import { Lock, LockOpen, Search, UserPlus, UserX, Users } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { ApiError } from '@/api/client';
import { useAdminUsers, useCreateUser, useDepartments, useUnlockUser, useUpdateUser } from '@/api/hooks';
import type { Role, User } from '@/api/types';
import { DataTable, Pagination, type Column } from '@/components/DataTable';
import { EmptyState } from '@/components/EmptyState';
import { ConfirmDialog, Modal } from '@/components/Modal';
import { PageHeader } from '@/components/PageHeader';
import { PasswordStrength } from '@/components/PasswordStrength';
import { Button } from '@/components/ui/button';
import { Avatar, Card } from '@/components/ui/card';
import { Field, Input, Select } from '@/components/ui/form';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { ROLE_LABEL } from '@/lib/constants';
import { cn, timeAgo } from '@/lib/utils';

const ROLES: Role[] = ['employee', 'agent', 'admin'];
const errMsg = (e: unknown) => (e as ApiError).message ?? 'Có lỗi xảy ra.';

const createSchema = z.object({
  fullName: z.string().trim().min(2, 'Họ tên tối thiểu 2 ký tự.').max(120),
  email: z.string().min(1, 'Nhập email.').email('Email chưa đúng định dạng.'),
  role: z.enum(['employee', 'agent', 'admin']),
  departmentId: z.string(),
  password: z.string().min(10, 'Tối thiểu 10 ký tự.').regex(/[a-z]/, 'Cần chữ thường.').regex(/[A-Z]/, 'Cần chữ hoa.').regex(/\d/, 'Cần chữ số.'),
});
type CreateForm = z.infer<typeof createSchema>;

function CreateUserModal({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const deps = useDepartments();
  const create = useCreateUser();
  const { register, handleSubmit, reset, watch, setError, formState: { errors } } = useForm<CreateForm>({
    resolver: zodResolver(createSchema),
    defaultValues: { role: 'employee', departmentId: '' },
  });
  const onSubmit = handleSubmit((v) =>
    create.mutate(
      { ...v, departmentId: v.departmentId ? Number(v.departmentId) : null },
      {
        onSuccess: () => {
          toast.success(`Đã tạo tài khoản ${v.email}.`);
          reset();
          onOpenChange(false);
        },
        onError: (e) => {
          const err = e as ApiError;
          if (err.code === 'CONFLICT') setError('email', { message: err.message });
          else toast.error(err.message);
        },
      },
    ),
  );
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Thêm người dùng" description="Tài khoản mới có thể đăng nhập ngay bằng mật khẩu tạm này.">
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <Field label="Họ và tên" error={errors.fullName?.message}>{(p) => <Input {...p} {...register('fullName')} />}</Field>
        <Field label="Email" error={errors.email?.message}>{(p) => <Input {...p} type="email" {...register('email')} />}</Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Vai trò">{(p) => <Select {...p} {...register('role')}>{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</Select>}</Field>
          <Field label="Phòng ban">{(p) => <Select {...p} {...register('departmentId')}><option value="">Chưa chọn</option>{deps.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>}</Field>
        </div>
        <Field label="Mật khẩu tạm" error={errors.password?.message}>
          {(p) => (<><Input {...p} type="password" autoComplete="new-password" {...register('password')} /><PasswordStrength password={watch('password') ?? ''} /></>)}
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Hủy</Button>
          <Button type="submit" loading={create.isPending}>Tạo tài khoản</Button>
        </div>
      </form>
    </Modal>
  );
}

export function AdminUsersPage() {
  const { user: me } = useAuth();
  const [q, setQ] = useState('');
  const [role, setRole] = useState<Role | ''>('');
  const [page, setPage] = useState(1);
  const dq = useDebounce(q);
  const { data, isLoading } = useAdminUsers({ q: dq || undefined, role: role || undefined, page });
  const deps = useDepartments();
  const update = useUpdateUser();
  const unlock = useUnlockUser();
  const [creating, setCreating] = useState(false);
  const [toggle, setToggle] = useState<User | null>(null);

  const change = (u: User, body: Parameters<typeof update.mutate>[0]['body'], ok: string) =>
    update.mutate({ id: u.id, body }, { onSuccess: () => toast.success(ok), onError: (e) => toast.error(errMsg(e)) });

  const columns: Column<User>[] = [
    {
      key: 'user',
      header: 'Người dùng',
      cell: (u) => (
        <div className="flex items-center gap-3">
          <Avatar name={u.fullName} />
          <div className="min-w-0">
            <p className="truncate font-medium">{u.fullName}{u.id === me?.id && <span className="ml-1.5 text-xs font-normal text-muted">(bạn)</span>}</p>
            <p className="truncate text-xs text-muted">{u.email}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Vai trò',
      cell: (u) => (
        <Select aria-label={`Vai trò của ${u.fullName}`} value={u.role} disabled={u.id === me?.id || update.isPending} onChange={(e) => change(u, { role: e.target.value as Role }, `Đã đổi vai trò của ${u.fullName}.`)} className="h-9 w-40 text-[13px]">
          {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
        </Select>
      ),
    },
    {
      key: 'dept',
      header: 'Phòng ban',
      cell: (u) => (
        <Select aria-label={`Phòng ban của ${u.fullName}`} value={u.department?.id ?? ''} disabled={update.isPending} onChange={(e) => change(u, { departmentId: e.target.value ? Number(e.target.value) : null }, `Đã đổi phòng ban của ${u.fullName}.`)} className="h-9 w-40 text-[13px]">
          <option value="">Chưa chọn</option>
          {deps.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
      ),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      cell: (u) => (
        <div className="flex flex-col items-start gap-1">
          <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium', u.isActive ? 'bg-green-100 text-green-800 dark:bg-green-500/15 dark:text-green-300' : 'bg-slate-200 text-slate-700 dark:bg-slate-500/20 dark:text-slate-300')}>
            {u.isActive ? 'Hoạt động' : 'Đã vô hiệu hóa'}
          </span>
          {u.isLocked && <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-800 dark:bg-red-500/15 dark:text-red-300"><Lock className="h-3 w-3" aria-hidden />Đang bị khóa</span>}
        </div>
      ),
    },
    { key: 'last', header: 'Đăng nhập gần nhất', cell: (u) => <span className="text-muted">{u.lastLoginAt ? timeAgo(u.lastLoginAt) : 'Chưa đăng nhập'}</span> },
    {
      key: 'actions',
      header: 'Thao tác',
      className: 'text-right',
      cell: (u) => (
        <div className="flex justify-end gap-2">
          {u.isLocked && (
            <Button size="sm" variant="outline" loading={unlock.isPending} onClick={() => unlock.mutate(u.id, { onSuccess: () => toast.success(`Đã mở khóa ${u.fullName}.`), onError: (e) => toast.error(errMsg(e)) })}>
              <LockOpen className="h-3.5 w-3.5" aria-hidden /> Mở khóa
            </Button>
          )}
          {u.id !== me?.id && (
            <Button size="sm" variant={u.isActive ? 'ghost' : 'outline'} onClick={() => (u.isActive ? setToggle(u) : change(u, { isActive: true }, `Đã kích hoạt ${u.fullName}.`))}>
              {u.isActive ? <><UserX className="h-3.5 w-3.5" aria-hidden /> Vô hiệu hóa</> : 'Kích hoạt'}
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="animate-fade-in">
      <PageHeader title="Người dùng" description="Quản lý tài khoản, vai trò và phòng ban." actions={<Button onClick={() => setCreating(true)}><UserPlus className="h-4 w-4" aria-hidden />Thêm người dùng</Button>} />
      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
          <div className="relative min-w-[12rem] flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
            <input type="search" aria-label="Tìm người dùng" placeholder="Tìm theo tên hoặc email…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} className="h-10 w-full rounded-xl border border-line bg-surface pl-10 pr-3 text-sm shadow-sm placeholder:text-muted/70" />
          </div>
          <Select aria-label="Lọc theo vai trò" value={role} onChange={(e) => { setRole(e.target.value as Role | ''); setPage(1); }} className="w-44">
            <option value="">Mọi vai trò</option>
            {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
          </Select>
        </div>
        <DataTable columns={columns} rows={data?.data} rowKey={(u) => u.id} loading={isLoading} empty={<EmptyState icon={Users} title="Không tìm thấy người dùng" description="Thử đổi từ khóa hoặc bộ lọc vai trò." />} />
        {data && <Pagination page={data.meta.page} pageSize={data.meta.pageSize} total={data.meta.total} onPage={setPage} />}
      </Card>

      <CreateUserModal open={creating} onOpenChange={setCreating} />
      <ConfirmDialog
        open={!!toggle}
        onOpenChange={(o) => !o && setToggle(null)}
        title={`Vô hiệu hóa ${toggle?.fullName}?`}
        description="Người này sẽ không đăng nhập được nữa và các phiên đang mở bị vô hiệu. Bạn có thể kích hoạt lại bất cứ lúc nào."
        confirmLabel="Vô hiệu hóa"
        danger
        loading={update.isPending}
        onConfirm={() => toggle && update.mutate({ id: toggle.id, body: { isActive: false } }, { onSuccess: () => { toast.success(`Đã vô hiệu hóa ${toggle.fullName}.`); setToggle(null); }, onError: (e) => { toast.error(errMsg(e)); setToggle(null); } })}
      />
    </div>
  );
}
