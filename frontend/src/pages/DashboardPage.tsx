import { AlarmClock, CheckCircle2, CircleDot, Loader, PartyPopper, Ticket, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useDashboard, useTickets } from '@/api/hooks';
import { PriorityBadge } from '@/components/Badges';
import { SlaCountdown } from '@/components/Countdown';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, Skeleton } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { STATUSES, STATUS_HEX, STATUS_LABEL } from '@/lib/constants';
import { cn } from '@/lib/utils';

const TOOLTIP_STYLE = {
  background: 'rgb(var(--surface))',
  border: '1px solid rgb(var(--line))',
  borderRadius: 12,
  boxShadow: '0 10px 30px -8px rgb(15 23 42 / 0.25)',
  color: 'rgb(var(--foreground))',
  fontSize: 13,
};
const AXIS = { fontSize: 12, fill: 'rgb(var(--muted))' };

function StatCard({ icon: Icon, label, value, tone, loading, to }: { icon: LucideIcon; label: string; value: number; tone: string; loading: boolean; to: string }) {
  return (
    <Link to={to} className="group block rounded-2xl outline-offset-2">
      <Card className="p-5 transition-all duration-150 group-hover:-translate-y-0.5 group-hover:shadow-pop">
        <div className="flex items-center justify-between">
          <p className="text-[13px] font-medium text-muted">{label}</p>
          <span className={cn('flex h-9 w-9 items-center justify-center rounded-xl', tone)}>
            <Icon className="h-[18px] w-[18px]" aria-hidden />
          </span>
        </div>
        {loading ? <Skeleton className="mt-3 h-9 w-16" /> : <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">{value}</p>}
      </Card>
    </Link>
  );
}

export function DashboardPage() {
  const { user } = useAuth();
  const { data, isLoading } = useDashboard();
  const resolved = useTickets({ status: 'resolved', sort: 'updatedAt', order: 'desc', pageSize: 100 });
  const staff = user?.role !== 'employee';

  const today = new Date().toDateString();
  const resolvedToday = (resolved.data?.data ?? []).filter((t) => t.resolvedAt && new Date(t.resolvedAt).toDateString() === today).length;

  const donut = STATUSES.map((s) => ({ key: s, name: STATUS_LABEL[s], value: data?.byStatus[s] ?? 0 })).filter((d) => d.value > 0);
  const line = (data?.last14Days ?? []).map((d) => ({ ...d, label: d.date.slice(8) + '/' + d.date.slice(5, 7) }));
  const empty = !isLoading && data?.total === 0;

  return (
    <div className="animate-fade-in">
      <PageHeader
        title={`Xin chào, ${user?.fullName.split(' ').slice(-1)[0]} 👋`}
        description={user?.role === 'employee' ? 'Tình hình các yêu cầu hỗ trợ của bạn.' : user?.role === 'agent' ? 'Tổng quan các ticket trong phạm vi bạn phụ trách.' : 'Tổng quan toàn hệ thống.'}
        actions={
          <Link to="/tickets/new">
            <Button>Tạo ticket</Button>
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard icon={CircleDot} label="Đang mở" value={data?.byStatus.open ?? 0} tone="bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300" loading={isLoading} to="/tickets?status=open" />
        <StatCard icon={Loader} label="Đang xử lý" value={(data?.byStatus.in_progress ?? 0) + (data?.byStatus.waiting ?? 0)} tone="bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" loading={isLoading} to="/tickets?status=in_progress" />
        <StatCard icon={AlarmClock} label="Sắp quá hạn" value={data?.dueSoon.length ?? 0} tone="bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300" loading={isLoading} to="/tickets?sort=createdAt&order=asc" />
        <StatCard icon={CheckCircle2} label="Đã giải quyết hôm nay" value={resolvedToday} tone="bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-300" loading={resolved.isLoading} to="/tickets?status=resolved" />
      </div>

      {empty ? (
        <Card className="mt-6">
          <EmptyState
            icon={Ticket}
            title="Chưa có ticket nào"
            description={staff ? 'Khi có yêu cầu mới trong phạm vi của bạn, số liệu sẽ xuất hiện ở đây.' : 'Gặp sự cố với máy tính, mạng hay phần mềm? Tạo ticket để được hỗ trợ.'}
            action={<Link to="/tickets/new"><Button>Tạo ticket đầu tiên</Button></Link>}
          />
        </Card>
      ) : (
        <>
          <div className="mt-6 grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader title="Ticket mới trong 14 ngày" />
              <div className="h-72 p-4 pt-2" role="img" aria-label="Biểu đồ đường số ticket tạo mới mỗi ngày trong 14 ngày gần nhất">
                {isLoading ? <Skeleton className="h-full w-full" /> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={line} margin={{ top: 12, right: 12, left: -20, bottom: 0 }}>
                      <CartesianGrid stroke="rgb(var(--line))" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} interval="preserveStartEnd" />
                      <YAxis allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} />
                      <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => [v, 'Ticket mới']} cursor={{ stroke: 'rgb(var(--line))' }} />
                      <Line type="monotone" dataKey="created" stroke="#4F46E5" strokeWidth={2.5} dot={{ r: 3, fill: '#4F46E5' }} activeDot={{ r: 5 }} />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </div>
            </Card>

            <Card>
              <CardHeader title="Theo trạng thái" />
              <div className="p-4 pt-2">
                {isLoading ? <Skeleton className="mx-auto h-52 w-52 rounded-full" /> : (
                  <>
                    <div className="relative h-52" role="img" aria-label="Biểu đồ tròn ticket theo trạng thái">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={donut} dataKey="value" nameKey="name" innerRadius={58} outerRadius={84} paddingAngle={3} stroke="none">
                            {donut.map((d) => <Cell key={d.key} fill={STATUS_HEX[d.key]} />)}
                          </Pie>
                          <Tooltip contentStyle={TOOLTIP_STYLE} />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-2xl font-semibold tabular-nums">{data?.total}</span>
                        <span className="text-xs text-muted">ticket</span>
                      </div>
                    </div>
                    <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                      {STATUSES.map((s) => (
                        <li key={s} className="flex items-center gap-2 text-muted">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_HEX[s] }} aria-hidden />
                          {STATUS_LABEL[s]}
                          <span className="ml-auto font-medium tabular-nums text-foreground">{data?.byStatus[s] ?? 0}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            </Card>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader title="Theo danh mục" />
              <div className="h-72 p-4 pt-2" role="img" aria-label="Biểu đồ cột ticket theo danh mục">
                {isLoading ? <Skeleton className="h-full w-full" /> : (data?.byCategory.length ?? 0) === 0 ? (
                  <p className="flex h-full items-center justify-center text-sm text-muted">Chưa có dữ liệu danh mục.</p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data?.byCategory} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
                      <CartesianGrid stroke="rgb(var(--line))" strokeDasharray="3 3" horizontal={false} />
                      <XAxis type="number" allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} />
                      <YAxis type="category" dataKey="name" width={120} tick={AXIS} tickLine={false} axisLine={false} />
                      <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: 'rgb(var(--subtle))' }} formatter={(v) => [v, 'Ticket']} />
                      <Bar dataKey="count" fill="#0D9488" radius={[0, 8, 8, 0]} barSize={18} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </Card>

            <Card>
              <CardHeader title="Sắp quá hạn SLA" action={<Link to="/tickets" className="text-[13px] font-medium text-brand hover:underline">Xem tất cả</Link>} />
              <div className="p-2 pt-3">
                {isLoading ? (
                  <div className="space-y-3 p-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
                ) : data && data.dueSoon.length > 0 ? (
                  <ul>
                    {data.dueSoon.map((t) => (
                      <li key={t.id}>
                        <Link to={`/tickets/${t.id}`} className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-subtle">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{t.title}</p>
                            <p className="mt-0.5 text-xs text-muted">{t.code} · {t.assignee?.fullName ?? 'Chưa giao'}</p>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <PriorityBadge priority={t.priority} />
                            <SlaCountdown dueAt={t.dueAt} status={t.status} compact />
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState icon={PartyPopper} title="Mọi thứ đang đúng hạn" description="Không có ticket nào sắp hoặc đã quá hạn SLA." className="py-10" />
                )}
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
