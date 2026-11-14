import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export function LogoMark({ className }: { className?: string }) {
  return (
    <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-700 text-white shadow-sm', className)}>
      <Check className="h-5 w-5" strokeWidth={3} aria-hidden />
    </span>
  );
}

export function Brand({ compact, light }: { compact?: boolean; light?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark className={light ? 'bg-white/20 from-white/25 to-white/10 ring-1 ring-white/30' : undefined} />
      {!compact && <span className={cn('text-lg font-semibold tracking-tight', light && 'text-white')}>ITDesk</span>}
    </span>
  );
}
