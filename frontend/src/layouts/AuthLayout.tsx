import { Clock, MessagesSquare, ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { Brand, LogoMark } from '@/components/Brand';
import { Button } from '@/components/ui/button';
import { useTheme } from '@/hooks/useTheme';
import { Moon, Sun } from 'lucide-react';

const POINTS = [
  { icon: Clock, text: 'Theo dõi SLA, không bỏ sót yêu cầu nào' },
  { icon: MessagesSquare, text: 'Trao đổi rõ ràng giữa nhân viên và kỹ thuật viên' },
  { icon: ShieldCheck, text: 'Phân quyền chặt chẽ, nhật ký kiểm toán đầy đủ' },
];

/** Bố cục chia đôi: bên trái giới thiệu (gradient), bên phải là form. */
export function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  const { theme, toggle } = useTheme();
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <section className="relative hidden overflow-hidden bg-gradient-to-br from-indigo-600 via-indigo-700 to-teal-600 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-white/10 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-teal-300/20 blur-3xl" aria-hidden />
        <Brand light />
        <div className="relative max-w-md">
          <h2 className="text-4xl font-semibold leading-tight tracking-tight">Hỗ trợ CNTT nhanh gọn, minh bạch.</h2>
          <p className="mt-4 text-lg text-indigo-100">Gửi yêu cầu, theo dõi tiến độ và nhận phản hồi ngay trong một nơi.</p>
          <ul className="mt-10 space-y-4">
            {POINTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-indigo-50">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20">
                  <Icon className="h-[18px] w-[18px]" aria-hidden />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-indigo-200">Hệ thống dùng cho môi trường lab học tập · dữ liệu giả.</p>
      </section>

      <section className="relative flex flex-col justify-center px-6 py-12 sm:px-12">
        <Button variant="ghost" size="icon" className="absolute right-4 top-4" onClick={toggle} aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}>
          {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
        </Button>
        <div className="mx-auto w-full max-w-sm animate-fade-in">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <LogoMark />
            <span className="text-lg font-semibold tracking-tight">ITDesk</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="mb-8 mt-2 text-sm text-muted">{subtitle}</p>
          {children}
        </div>
      </section>
    </div>
  );
}
