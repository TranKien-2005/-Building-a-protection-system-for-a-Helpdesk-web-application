import { cn } from '@/lib/utils';

export function scorePassword(pw: string): { score: number; label: string } {
  let s = 0;
  if (pw.length >= 10) s++;
  if (pw.length >= 14) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  const score = pw.length === 0 ? 0 : Math.min(4, Math.max(1, s - (pw.length < 10 ? 1 : 0)));
  return { score, label: ['', 'Yếu', 'Tạm được', 'Khá mạnh', 'Rất mạnh'][score] };
}

const COLORS = ['', 'bg-red-500', 'bg-orange-500', 'bg-lime-500', 'bg-green-600'];

export function PasswordStrength({ password }: { password: string }) {
  const { score, label } = scorePassword(password);
  return (
    <div aria-live="polite" className="mt-2">
      <div className="flex gap-1.5" aria-hidden>
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className={cn('h-1.5 flex-1 rounded-full bg-line transition-colors duration-200', i <= score && COLORS[score])} />
        ))}
      </div>
      <p className="mt-1.5 text-xs text-muted">{password ? `Độ mạnh: ${label}` : 'Tối thiểu 10 ký tự, gồm chữ hoa, chữ thường và số.'}</p>
    </div>
  );
}
