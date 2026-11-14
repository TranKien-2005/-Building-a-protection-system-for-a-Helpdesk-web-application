import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Eye, EyeOff, MailCheck } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { api, ApiError } from '@/api/client';
import { PasswordStrength } from '@/components/PasswordStrength';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/form';
import { useAuth } from '@/hooks/useAuth';
import { AuthLayout } from '@/layouts/AuthLayout';

const loginSchema = z.object({
  email: z.string().min(1, 'Nhập email của bạn.').email('Email chưa đúng định dạng.'),
  password: z.string().min(1, 'Nhập mật khẩu.'),
});
type LoginForm = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({ resolver: zodResolver(loginSchema) });

  const onSubmit = handleSubmit(async (v) => {
    setError(null);
    try {
      const user = await login(v.email, v.password);
      toast.success(`Chào mừng trở lại, ${user.fullName}!`);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from && from !== '/login' ? from : '/', { replace: true });
    } catch (e) {
      const err = e as ApiError;
      setError(err.code === 'ACCOUNT_LOCKED' ? 'Tài khoản đang bị khóa tạm thời do đăng nhập sai nhiều lần. Hãy thử lại sau ít phút hoặc nhờ quản trị viên mở khóa.' : err.code === 'RATE_LIMITED' ? 'Bạn thử quá nhiều lần. Vui lòng đợi một chút rồi thử lại.' : err.message);
    }
  });

  return (
    <AuthLayout title="Đăng nhập" subtitle="Dùng tài khoản công ty để gửi và theo dõi yêu cầu hỗ trợ.">
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {error && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-[13px] font-medium text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
            {error}
          </div>
        )}
        <Field label="Email" error={errors.email?.message}>
          {(p) => <Input {...p} type="email" autoComplete="username" placeholder="ten@congty.vn" autoFocus {...register('email')} />}
        </Field>
        <Field label="Mật khẩu" error={errors.password?.message}>
          {(p) => (
            <div className="relative">
              <Input {...p} type={show ? 'text' : 'password'} autoComplete="current-password" placeholder="••••••••" className="pr-11" {...register('password')} />
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-2 text-muted transition-colors hover:text-foreground"
                aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                aria-pressed={show}
              >
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          )}
        </Field>
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-[13px] font-medium text-brand hover:underline">
            Quên mật khẩu?
          </Link>
        </div>
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          Đăng nhập
        </Button>
      </form>
    </AuthLayout>
  );
}

export function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<{ email: string }>({
    resolver: zodResolver(z.object({ email: z.string().min(1, 'Nhập email của bạn.').email('Email chưa đúng định dạng.') })),
  });
  const onSubmit = handleSubmit(async ({ email }) => {
    try {
      await api.post('/auth/forgot-password', { email });
      setSent(true);
    } catch (e) {
      toast.error((e as ApiError).message);
    }
  });

  return (
    <AuthLayout title="Quên mật khẩu" subtitle="Nhập email, chúng tôi sẽ gửi hướng dẫn đặt lại mật khẩu.">
      {sent ? (
        <div className="rounded-2xl border border-line bg-surface p-6 text-center shadow-card animate-fade-in">
          <MailCheck className="mx-auto mb-3 h-10 w-10 text-green-600" aria-hidden />
          <p className="font-medium">Đã gửi hướng dẫn</p>
          <p className="mt-1 text-sm text-muted">Nếu email tồn tại trong hệ thống, bạn sẽ nhận được liên kết đặt lại mật khẩu (hiệu lực 30 phút).</p>
        </div>
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-5">
          <Field label="Email" error={errors.email?.message}>
            {(p) => <Input {...p} type="email" autoComplete="email" placeholder="ten@congty.vn" autoFocus {...register('email')} />}
          </Field>
          <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
            Gửi hướng dẫn
          </Button>
        </form>
      )}
      <Link to="/login" className="mt-6 inline-flex items-center gap-1.5 text-[13px] font-medium text-brand hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Quay lại đăng nhập
      </Link>
    </AuthLayout>
  );
}

const resetSchema = z
  .object({
    newPassword: z.string().min(10, 'Tối thiểu 10 ký tự.').regex(/[a-z]/, 'Cần chữ thường.').regex(/[A-Z]/, 'Cần chữ hoa.').regex(/\d/, 'Cần chữ số.'),
    confirm: z.string(),
  })
  .refine((v) => v.newPassword === v.confirm, { path: ['confirm'], message: 'Mật khẩu nhập lại chưa khớp.' });

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const navigate = useNavigate();
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm<z.infer<typeof resetSchema>>({ resolver: zodResolver(resetSchema) });
  const onSubmit = handleSubmit(async (v) => {
    try {
      await api.post('/auth/reset-password', { token, newPassword: v.newPassword });
      toast.success('Đã đặt lại mật khẩu. Hãy đăng nhập.');
      navigate('/login', { replace: true });
    } catch (e) {
      toast.error((e as ApiError).message);
    }
  });
  return (
    <AuthLayout title="Đặt lại mật khẩu" subtitle="Chọn mật khẩu mới cho tài khoản của bạn.">
      {!token ? (
        <p role="alert" className="text-sm font-medium text-red-600">Liên kết không hợp lệ. Hãy yêu cầu đặt lại mật khẩu lần nữa.</p>
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-5">
          <Field label="Mật khẩu mới" error={errors.newPassword?.message}>
            {(p) => (
              <>
                <Input {...p} type="password" autoComplete="new-password" {...register('newPassword')} />
                <PasswordStrength password={watch('newPassword') ?? ''} />
              </>
            )}
          </Field>
          <Field label="Nhập lại mật khẩu" error={errors.confirm?.message}>
            {(p) => <Input {...p} type="password" autoComplete="new-password" {...register('confirm')} />}
          </Field>
          <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
            Đặt lại mật khẩu
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
