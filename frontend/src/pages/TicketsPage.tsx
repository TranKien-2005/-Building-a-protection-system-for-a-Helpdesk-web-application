import { Columns3, Inbox, Lock, MessageSquare, Paperclip, Plus, Search, SearchX, Table2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ApiError } from '@/api/client';
import { useAgents, useCategories, useMoveTicket, useTickets } from '@/api/hooks';
import type { Priority, Status, Ticket, TicketQuery } from '@/api/types';
import { ConfidentialBadge, PriorityBadge, StatusBadge } from '@/components/Badges';
import { SlaCountdown } from '@/components/Countdown';
import { DataTable, Pagination, type Column } from '@/components/DataTable';
import { EmptyState } from '@/components/EmptyState';
import { FilterChip } from '@/components/FilterChip';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, Skeleton } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { PRIORITIES, PRIORITY_LABEL, STATUSES, STATUS_DOT, STATUS_LABEL, TRANSITIONS } from '@/lib/constants';
import { cn, timeAgo } from '@/lib/utils';

const PAGE_SIZE = 15;

export function TicketsPage({ scope }: { scope: 'all' | 'mine' }) {
  const { user } = useAuth();
  const staff = user?.role !== 'employee';
  const [params, setParams] = useSearchParams();
  const view = params.get('view') === 'kanban' ? 'kanban' : 'table';

  const set = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    if (!('page' in patch)) next.delete('page');
    setParams(next, { replace: true });
  };

  // Ô tìm kiếm có debounce, đồng bộ lên URL
  const urlQ = params.get('q') ?? '';
  const [search, setSearch] = useState(urlQ);
  const debounced = useDebounce(search);
  useEffect(() => setSearch(urlQ), [urlQ]);
  useEffect(() => {
    if (debounced !== urlQ) set({ q: debounced || undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const sort = (params.get('sort') as TicketQuery['sort']) || 'createdAt';
  const order = (params.get('order') as 'asc' | 'desc') || 'desc';
  const page = Number(params.get('page') ?? 1) || 1;

  const filters: TicketQuery = {
    status: (params.get('status') as Status) || undefined,
    priority: (params.get('priority') as Priority) || undefined,
    categoryId: params.get('categoryId') ? Number(params.get('categoryId')) : undefined,
    assigneeId: params.get('assignee') === 'none' ? 'none' : params.get('assignee') ? Number(params.get('assignee')) : undefined,
    q: urlQ || undefined,
  };
  if (scope === 'mine') {
    if (staff) filters.assigneeId = user!.id;
    else filters.mine = true;
  }

  const query: TicketQuery =
    view === 'kanban'
      ? { ...filters, status: undefined, sort: 'updatedAt', order: 'desc', pageSize: 100 }
      : { ...filters, sort, order, page, pageSize: PAGE_SIZE };
  const { data, isLoading, isFetching } = useTickets(query);
  const categories = useCategories();
  const agents = useAgents(staff && scope === 'all');

  const activeCount = [filters.status, filters.priority, filters.categoryId, params.get('assignee'), urlQ].filter(Boolean).length;
  const clearAll = () => setParams(new URLSearchParams(view === 'kanban' ? { view } : {}), { replace: true });

  const onSort = (key: string) => {
    if (sort === key) set({ sort: key, order: order === 'asc' ? 'desc' : 'asc' });
    else set({ sort: key, order: 'desc' });
  };

  const columns: Column<Ticket>[] = [
    {
      key: 'title',
      header: 'Ticket',
      cell: (t) => (
        <div className="min-w-0 max-w-[26rem]">
          <Link to={`/tickets/${t.id}`} className="block truncate font-medium hover:text-brand hover:underline" onClick={(e) => e.stopPropagation()}>
            {t.title}
          </Link>
          <div className="mt-0.5 flex items-center gap-2 text-xs text-muted">
            <span>{t.code}</span>
            {t.isConfidential && <Lock className="h-3 w-3" aria-label="Ticket bảo mật" />}
            {t.commentCount > 0 && <span className="inline-flex items-center gap-0.5"><MessageSquare className="h-3 w-3" aria-hidden />{t.commentCount}</span>}
            {t.attachmentCount > 0 && <span className="inline-flex items-center gap-0.5"><Paperclip className="h-3 w-3" aria-hidden />{t.attachmentCount}</span>}
          </div>
        </div>
      ),
    },
    { key: 'status', header: 'Trạng thái', cell: (t) => <StatusBadge status={t.status} /> },
    { key: 'priority', header: 'Ưu tiên', sortKey: 'priority', cell: (t) => <PriorityBadge priority={t.priority} /> },
    { key: 'category', header: 'Danh mục', cell: (t) => <span className="text-muted">{t.category?.name ?? '—'}</span> },
    { key: 'assignee', header: 'Người xử lý', cell: (t) => (t.assignee ? t.assignee.fullName : <span className="text-muted">Chưa giao</span>) },
    { key: 'sla', header: 'Hạn SLA', cell: (t) => <SlaCountdown dueAt={t.dueAt} status={t.status} compact /> },
    { key: 'created', header: 'Tạo lúc', sortKey: 'createdAt', cell: (t) => <span className="whitespace-nowrap text-muted">{timeAgo(t.createdAt)}</span> },
  ];

  const emptyState = (
    <EmptyState
      icon={activeCount > 0 ? SearchX : Inbox}
      title={activeCount > 0 ? 'Không có ticket phù hợp' : scope === 'mine' ? 'Bạn chưa có ticket nào' : 'Chưa có ticket nào'}
      description={activeCount > 0 ? 'Thử bỏ bớt bộ lọc hoặc dùng từ khóa khác.' : 'Tạo ticket mới để được hỗ trợ.'}
      action={
        activeCount > 0 ? (
          <Button variant="outline" onClick={clearAll}>Xóa bộ lọc</Button>
        ) : (
          <Link to="/tickets/new"><Button><Plus className="h-4 w-4" />Tạo ticket</Button></Link>
        )
      }
    />
  );

  return (
    <div className="animate-fade-in">
      <PageHeader
        title={scope === 'mine' ? 'Ticket của tôi' : 'Tất cả ticket'}
        description={scope === 'mine' ? (staff ? 'Các ticket được giao cho bạn.' : 'Các yêu cầu hỗ trợ bạn đã gửi.') : 'Các ticket trong phạm vi bạn được xem.'}
        actions={
          <Link to="/tickets/new">
            <Button><Plus className="h-4 w-4" />Tạo ticket</Button>
          </Link>
        }
      />

      <Card>
        <div className="space-y-3 border-b border-line p-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[12rem] flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm theo tiêu đề hoặc mô tả…"
                aria-label="Tìm ticket"
                maxLength={100}
                className="h-10 w-full rounded-xl border border-line bg-surface pl-10 pr-3 text-sm shadow-sm transition-colors placeholder:text-muted/70 hover:border-muted/50"
              />
            </div>
            <div className="ml-auto inline-flex rounded-xl bg-subtle p-1" role="group" aria-label="Kiểu hiển thị">
              {([['table', 'Bảng', Table2], ['kanban', 'Kanban', Columns3]] as const).map(([v, label, Icon]) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={view === v}
                  onClick={() => set({ view: v === 'table' ? undefined : v, sort: undefined, order: undefined })}
                  className={cn('inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium transition-colors duration-150', view === v ? 'bg-surface text-foreground shadow-sm' : 'text-muted hover:text-foreground')}
                >
                  <Icon className="h-4 w-4" aria-hidden />
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {view === 'table' && (
              <FilterChip label="Trạng thái" value={filters.status} options={STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))} onChange={(v) => set({ status: v })} />
            )}
            <FilterChip label="Ưu tiên" value={filters.priority} options={PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABEL[p] }))} onChange={(v) => set({ priority: v })} />
            <FilterChip label="Danh mục" value={filters.categoryId?.toString()} options={(categories.data ?? []).map((c) => ({ value: String(c.id), label: c.name }))} onChange={(v) => set({ categoryId: v })} />
            {staff && scope === 'all' && (
              <FilterChip
                label="Người xử lý"
                value={params.get('assignee') ?? undefined}
                options={[{ value: 'none', label: 'Chưa giao' }, ...(agents.data ?? []).map((a) => ({ value: String(a.id), label: a.id === user!.id ? `${a.fullName} (tôi)` : a.fullName }))]}
                onChange={(v) => set({ assignee: v })}
              />
            )}
            {activeCount > 0 && (
              <button type="button" onClick={clearAll} className="inline-flex h-9 items-center gap-1 rounded-full px-3 text-[13px] font-medium text-muted transition-colors hover:text-foreground">
                <X className="h-3.5 w-3.5" aria-hidden /> Xóa bộ lọc
              </button>
            )}
          </div>
        </div>

        {view === 'table' ? (
          <div className={cn('transition-opacity duration-150', isFetching && !isLoading && 'opacity-70')}>
            <DataTable
              columns={columns}
              rows={data?.data}
              rowKey={(t) => t.id}
              loading={isLoading}
              empty={emptyState}
              sort={{ key: sort, order }}
              onSort={onSort}
              rowHref={(t) => `/tickets/${t.id}`}
              renderCard={(t) => (
                <Link to={`/tickets/${t.id}`} className="block space-y-2 p-4 transition-colors hover:bg-subtle/60">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-medium leading-snug">{t.title}</p>
                    <PriorityBadge priority={t.priority} />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={t.status} />
                    {t.isConfidential && <ConfidentialBadge />}
                  </div>
                  <div className="flex items-center justify-between text-xs text-muted">
                    <span>{t.code} · {timeAgo(t.createdAt)}</span>
                    <SlaCountdown dueAt={t.dueAt} status={t.status} compact />
                  </div>
                </Link>
              )}
            />
            {data && <Pagination page={data.meta.page} pageSize={data.meta.pageSize} total={data.meta.total} onPage={(p) => set({ page: String(p) })} />}
          </div>
        ) : (
          <Kanban tickets={data?.data} loading={isLoading} canMove={staff} empty={emptyState} />
        )}
      </Card>
    </div>
  );
}

function Kanban({ tickets, loading, canMove, empty }: { tickets: Ticket[] | undefined; loading: boolean; canMove: boolean; empty: React.ReactNode }) {
  const move = useMoveTicket();
  const [drag, setDrag] = useState<Ticket | null>(null);
  const [over, setOver] = useState<Status | null>(null);
  const grouped = useMemo(() => {
    const g = Object.fromEntries(STATUSES.map((s) => [s, [] as Ticket[]])) as Record<Status, Ticket[]>;
    tickets?.forEach((t) => g[t.status].push(t));
    return g;
  }, [tickets]);

  if (!loading && tickets?.length === 0) return <>{empty}</>;

  const valid = (to: Status) => !!drag && drag.status !== to && TRANSITIONS[drag.status].includes(to);

  const drop = (to: Status) => {
    const t = drag;
    setDrag(null);
    setOver(null);
    if (!t || t.status === to) return;
    if (!TRANSITIONS[t.status].includes(to)) {
      toast.error(`Không thể chuyển từ "${STATUS_LABEL[t.status]}" sang "${STATUS_LABEL[to]}".`);
      return;
    }
    move.mutate(
      { id: t.id, status: to },
      {
        onSuccess: () => toast.success(`Đã chuyển "${t.title}" sang ${STATUS_LABEL[to]}.`),
        onError: (e) => toast.error((e as ApiError).message),
      },
    );
  };

  return (
    <div>
      {canMove && <p className="px-4 pt-3 text-xs text-muted">Kéo thẻ sang cột khác để đổi trạng thái (trên điện thoại, hãy mở ticket để đổi).</p>}
      <div className="flex gap-4 overflow-x-auto p-4">
        {STATUSES.map((s) => (
          <section
            key={s}
            aria-label={STATUS_LABEL[s]}
            onDragOver={(e) => {
              if (valid(s)) {
                e.preventDefault();
                setOver(s);
              }
            }}
            onDragLeave={() => setOver((o) => (o === s ? null : o))}
            onDrop={(e) => {
              e.preventDefault();
              drop(s);
            }}
            className={cn('w-72 shrink-0 rounded-2xl bg-subtle/70 p-2.5 transition-colors duration-150', over === s && 'bg-primary-soft ring-2 ring-primary/50', drag && valid(s) && over !== s && 'ring-1 ring-primary/30')}
          >
            <h3 className="flex items-center gap-2 px-2 py-2 text-[13px] font-semibold">
              <span className={cn('h-2 w-2 rounded-full', STATUS_DOT[s])} aria-hidden />
              {STATUS_LABEL[s]}
              <span className="ml-auto rounded-full bg-surface px-2 py-0.5 text-xs font-medium text-muted">{grouped[s].length}</span>
            </h3>
            <ul className="min-h-[3rem] space-y-2.5">
              {loading
                ? [0, 1].map((i) => <li key={i}><Skeleton className="h-24 w-full rounded-xl" /></li>)
                : grouped[s].map((t) => (
                    <li
                      key={t.id}
                      draggable={canMove && t.status !== 'closed'}
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', t.id);
                        setDrag(t);
                      }}
                      onDragEnd={() => {
                        setDrag(null);
                        setOver(null);
                      }}
                      className={cn(drag?.id === t.id && 'opacity-40')}
                    >
                      <Link to={`/tickets/${t.id}`} className={cn('block rounded-xl border border-line bg-surface p-3.5 shadow-card transition-all duration-150 hover:-translate-y-0.5 hover:shadow-pop', canMove && t.status !== 'closed' && 'cursor-grab active:cursor-grabbing')} draggable={false}>
                        <div className="flex items-center justify-between gap-2 text-xs text-muted">
                          <span>{t.code}</span>
                          {t.isConfidential && <Lock className="h-3 w-3" aria-label="Ticket bảo mật" />}
                        </div>
                        <p className="mt-1.5 line-clamp-2 text-sm font-medium leading-snug">{t.title}</p>
                        <div className="mt-3 flex items-center justify-between gap-2">
                          <PriorityBadge priority={t.priority} />
                          <SlaCountdown dueAt={t.dueAt} status={t.status} compact />
                        </div>
                        <p className="mt-2 truncate text-xs text-muted">{t.assignee ? t.assignee.fullName : 'Chưa giao'}</p>
                      </Link>
                    </li>
                  ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
