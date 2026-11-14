import { AlertTriangle, ArrowDown, ArrowUp, Flame, Minus } from 'lucide-react';
import type { Priority, Status } from '@/api/types';
import { PRIORITY_LABEL, PRIORITY_STYLE, STATUS_DOT, STATUS_LABEL, STATUS_STYLE } from '@/lib/constants';
import { cn } from '@/lib/utils';

const pill = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium';

export function StatusBadge({ status, className }: { status: Status; className?: string }) {
  return (
    <span className={cn(pill, STATUS_STYLE[status], className)}>
      <span className={cn('h-1.5 w-1.5 rounded-full', STATUS_DOT[status])} aria-hidden />
      {STATUS_LABEL[status]}
    </span>
  );
}

// Biểu tượng đi kèm màu để không chỉ phụ thuộc vào màu sắc
const PRIORITY_ICON = { low: ArrowDown, medium: Minus, high: ArrowUp, urgent: Flame } as const;

export function PriorityBadge({ priority, className }: { priority: Priority; className?: string }) {
  const Icon = PRIORITY_ICON[priority];
  return (
    <span className={cn(pill, PRIORITY_STYLE[priority], className)}>
      <Icon className="h-3 w-3" aria-hidden />
      {PRIORITY_LABEL[priority]}
    </span>
  );
}

export function ConfidentialBadge() {
  return (
    <span className={cn(pill, 'bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-300')}>
      <AlertTriangle className="h-3 w-3" aria-hidden />
      Bảo mật
    </span>
  );
}
