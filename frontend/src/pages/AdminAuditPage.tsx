import { ChevronDown, ScrollText, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { useAuditLogs } from '@/api/hooks';
import type { AuditLog } from '@/api/types';
import { DataTable, Pagination, type Column } from '@/components/DataTable';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/form';
import { AUDIT_ACTIONS, AUDIT_WARN } from '@/lib/constants';
import { cn, formatDateTime } from '@/lib/utils';

// <input type="datetime-local"> → ISO (giờ địa phương → UTC)
const toIso = (v: string, end = false) => (v ? new Date(end ? `${v}:59.999` : v).toISOString() : undefined);

function Details({ log }: { log: AuditLog }) {
  const entries = Object.entries(log.metadata ?? {});
  return (
    <dl className="grid gap-x-6 gap-y-1.5 text-[13px] sm:grid-cols-2">
      <div><dt className="inline text-muted">Đối tượng: </dt><dd className="inline font-medium">{log.entityType ?? '—'} {log.entityId ? `#${log.entityId}` : ''}</dd></div>
      <div><dt className="inline text-muted">Địa chỉ IP: </dt><dd className="inline font-mono">{log.ip ?? '—'}</dd></div>
      <div className="sm:col-span-2"><dt className="inline text-muted">Trình duyệt: </dt><dd className="inline break-all">{log.userAgent ?? '—'}</dd></div>
      {entries.map(([k, v]) => (
        <div key={k}><dt className="inline text-muted">{k}: </dt><dd className="inline font-mono">{typeof v === 'object' ? JSON.stringify(v) : String(v)}</dd></div>
      ))}
    </dl>
  );
}

export function AdminAuditPage() {
  const [action, setAction] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<number | null>(null);
  const invalidRange = !!from && !!to && from > to;
  const { data, isLoading } = useAuditLogs({ action: action || undefined, from: invalidRange ? undefined : toIso(from), to: invalidRange ? undefined : toIso(to, true), page });

  const columns: Column<AuditLog>[] = [
    { key: 'time', header: 'Thời gian', cell: (l) => <span className="whitespace-nowrap tabular-nums text-muted">{formatDateTime(l.createdAt)}</span> },
    {
      key: 'action',
      header: 'Hành động',
      cell: (l) => (
        <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium', AUDIT_WARN.has(l.action) ? 'bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300' : 'bg-subtle')}>
          {AUDIT_WARN.has(l.action) && <ShieldAlert className="h-3 w-3" aria-hidden />}
          {AUDIT_ACTIONS[l.action] ?? l.action}
        </span>
      ),
    },
    { key: 'actor', header: 'Người thực hiện', cell: (l) => l.actor?.fullName ?? <span className="text-muted">Không xác định</span> },
    { key: 'ip', header: 'IP', cell: (l) => <span className="font-mono text-xs text-muted">{l.ip ?? '—'}</span> },
    {
      key: 'more',
      header: 'Chi tiết',
      className: 'w-24 text-right',
      cell: (l) => (
        <button type="button" onClick={(e) => { e.stopPropagation(); setOpen(open === l.id ? null : l.id); }} aria-expanded={open === l.id} aria-controls={`audit-${l.id}`} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[13px] font-medium text-brand hover:bg-subtle">
          Xem <ChevronDown className={cn('h-3.5 w-3.5 transition-transform duration-150', open === l.id && 'rotate-180')} aria-hidden />
        </button>
      ),
    },
  ];

  return (
    <div className="animate-fade-in">
      <PageHeader title="Nhật ký kiểm toán" description="Mọi hành động quan trọng trong hệ thống. Chỉ đọc, không thể sửa hoặc xóa." />
      <Card>
        <div className="flex flex-wrap items-end gap-3 border-b border-line p-4">
          <label className="space-y-1.5 text-[13px] font-medium">Hành động
            <Select value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} className="w-64">
              <option value="">Tất cả hành động</option>
              {Object.entries(AUDIT_ACTIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          </label>
          <label className="space-y-1.5 text-[13px] font-medium">Từ
            <Input type="datetime-local" value={from} max={to || undefined} onChange={(e) => { setFrom(e.target.value); setPage(1); }} className="w-52" />
          </label>
          <label className="space-y-1.5 text-[13px] font-medium">Đến
            <Input type="datetime-local" value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); setPage(1); }} className="w-52" />
          </label>
          {(action || from || to) && <Button variant="ghost" onClick={() => { setAction(''); setFrom(''); setTo(''); setPage(1); }}>Xóa bộ lọc</Button>}
          {invalidRange && <p role="alert" className="w-full text-xs font-medium text-red-600">Thời điểm bắt đầu phải trước thời điểm kết thúc.</p>}
        </div>

        <DataTable
          columns={columns}
          rows={data?.data}
          rowKey={(l) => l.id}
          loading={isLoading}
          empty={<EmptyState icon={ScrollText} title="Không có bản ghi" description="Không có sự kiện nào khớp với bộ lọc hiện tại." />}
          renderCard={(l) => (
            <div className="space-y-1.5 p-4">
              <div className="flex items-center justify-between gap-2"><span className="text-sm font-medium">{AUDIT_ACTIONS[l.action] ?? l.action}</span><span className="text-xs text-muted">{formatDateTime(l.createdAt)}</span></div>
              <p className="text-[13px] text-muted">{l.actor?.fullName ?? 'Không xác định'} · {l.ip ?? '—'}</p>
              <Details log={l} />
            </div>
          )}
        />
        {open !== null && data?.data.find((l) => l.id === open) && (
          <div id={`audit-${open}`} className="hidden border-t border-line bg-subtle/60 p-4 md:block animate-fade-in">
            <Details log={data.data.find((l) => l.id === open)!} />
          </div>
        )}
        {data && <Pagination page={data.meta.page} pageSize={data.meta.pageSize} total={data.meta.total} onPage={setPage} />}
      </Card>
    </div>
  );
}
