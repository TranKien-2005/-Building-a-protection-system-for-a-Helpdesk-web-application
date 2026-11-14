import { AlarmClock, CheckCircle2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Status } from '@/api/types';
import { cn, formatDateTime, slaRemaining } from '@/lib/utils';

/** Đếm ngược SLA, cập nhật mỗi 30 giây. */
export function SlaCountdown({ dueAt, status, compact }: { dueAt: string; status: Status; compact?: boolean }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  if (status === 'resolved' || status === 'closed') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
        <CheckCircle2 className="h-4 w-4 text-green-600" aria-hidden /> Đã hoàn thành
      </span>
    );
  }
  const r = slaRemaining(dueAt, now);
  return (
    <span
      title={`Hạn: ${formatDateTime(dueAt)}`}
      className={cn('inline-flex items-center gap-1.5 text-[13px] font-medium', r.overdue ? 'text-red-600 dark:text-red-400' : r.soon ? 'text-orange-700 dark:text-orange-400' : 'text-muted')}
    >
      <AlarmClock className="h-4 w-4" aria-hidden />
      {r.overdue ? `Quá hạn ${r.text}` : compact ? r.text : `Còn ${r.text}`}
    </span>
  );
}
