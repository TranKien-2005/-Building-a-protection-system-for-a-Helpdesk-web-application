import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { api, ApiError } from '@/api/client';
import { PageHeader } from '@/components/PageHeader';
import { PasswordStrength } from '@/components/PasswordStrength';
import { Button } from '@/components/ui/button';
import { Avatar, Card, CardHeader } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/form';
import { useAuth } from '@/hooks/useAuth';
import { ROLE_LABEL } from '@/lib/constants';
import { formatDate } from '@/lib/utils';

const schema = z
  .object({
    currentPassword: z.string().min(1, 'Nhập mật khẩu hiện tại.'),
    newPassword: z.string().min(10, 'Tối thiểu 10 ký tự.').regex(/[a-z]/, 'Cần chữ thường.').regex(/[A-Z]/, 'Cần chữ hoa.').regex(/\d/, 'Cần chữ số.'),
    confirm: z.string().min(1, 'Nhập lại mật khẩu mới.'),
  })
  .refine((v) => v.newPassword === v.confirm, { path: ['confirm'], message: 'Mật khẩu nhập lại chưa khớp.' })
  .refine((v) => v.newPassword !== v.currentPassword, { path: ['newPassword'], message: 'Mật khẩu mới phải khác mật khẩu cũ.' });

export function ProfilePage() {
  const { user } = useAuth();
  const { register, handleSubmit, reset, watch, setError, formState: { errors, isSubmitting } } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });

  const onSubmit = handleSubmit(async (v) => {
    try {
      await api.post('/auth/change-password', { currentPassword: v.currentPassword, newPassword: v.newPassword });
      toast.success('Đã đổi mật khẩu.');
      reset();
    } catch (e) {
      const err = e as ApiError;
      if (err.status === 401) setError('currentPassword', { message: err.message });
      else toast.error(err.message);
    }
  });

  if (!user) return null;
  return (
    <div className="mx-auto max-w-4xl animate-fade-in">
      <PageHeader title="Hồ sơ cá nhân" description="Thông tin tài khoản và bảo mật." />
      <div className="grid gap-6 md:grid-cols-[18rem_1fr]">
        <Card className="h-fit p-6 text-center">
          <Avatar name={user.fullName} size="lg" className="mx-auto" />
          <h2 className="mt-4 text-lg font-semibold">{user.fullName}</h2>
          <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-primary-soft/60 px-3 py-1 text-xs font-medium text-brand"><ShieldCheck className="h-3.5 w-3.5" aria-hidden />{ROLE_LABEL[user.role]}</p>
          <dl className="mt-5 space-y-3 border-t border-line pt-5 text-left text-sm">
            <div className="flex items-center gap-2.5"><Mail className="h-4 w-4 shrink-0 text-muted" aria-hidden /><dd className="min-w-0 truncate"><dt className="sr-only">Email</dt>{user.email}</dd></div>
            <div className="flex items-center gap-2.5"><Building2 className="h-4 w-4 shrink-0 text-muted" aria-hidden /><dd><dt className="sr-only">Phòng ban</dt>{user.department?.name ?? 'Chưa thuộc phòng ban'}</dd></div>
            <p className="text-xs text-muted">Tham gia từ {formatDate(user.createdAt)}</p>
          </dl>
        </Card>

        <Card>
          <CardHeader title={<span className="flex items-center gap-2"><KeyRound className="h-4 w-4 text-brand" aria-hidden />Đổi mật khẩu</span>} />
          <form onSubmit={onSubmit} noValidate className="space-y-5 p-5">
            <Field label="Mật khẩu hiện tại" error={errors.currentPassword?.message}>{(p) => <Input {...p} type="password" autoComplete="current-password" {...register('currentPassword')} />}</Field>
            <Field label="Mật khẩu mới" error={errors.newPassword?.message}>
              {(p) => (<><Input {...p} type="password" autoComplete="new-password" {...register('newPassword')} /><PasswordStrength password={watch('newPassword') ?? ''} /></>)}
            </Field>
            <Field label="Nhập lại mật khẩu mới" error={errors.confirm?.message}>{(p) => <Input {...p} type="password" autoComplete="new-password" {...register('confirm')} />}</Field>
            <div className="flex justify-end"><Button type="submit" loading={isSubmitting}>Cập nhật mật khẩu</Button></div>
          </form>
        </Card>
      </div>
    </div>
  );
}
