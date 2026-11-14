import { ArrowLeft, Download, EyeOff, Lock, Paperclip, Send, UserCheck, UserMinus } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { api, ApiError } from '@/api/client';
import { useAddComment, useAgents, useCategories, useComments, useTicket, useUpdateTicket, useUploadAttachment } from '@/api/hooks';
import type { Priority, Status } from '@/api/types';
import { ConfidentialBadge, PriorityBadge, StatusBadge } from '@/components/Badges';
import { SlaCountdown } from '@/components/Countdown';
import { EmptyState } from '@/components/EmptyState';
import { FileTypeIcon, validateFile } from '@/components/FileDropzone';
import { Markdown } from '@/components/Markdown';
import { ConfirmDialog } from '@/components/Modal';
import { Button } from '@/components/ui/button';
import { Avatar, Card, CardHeader, Skeleton } from '@/components/ui/card';
import { Select, Textarea } from '@/components/ui/form';
import { useAuth } from '@/hooks/useAuth';
import { PRIORITIES, PRIORITY_LABEL, ROLE_LABEL, STATUS_LABEL, TRANSITIONS } from '@/lib/constants';
import { cn, formatBytes, formatDateTime, timeAgo } from '@/lib/utils';
import { NotFoundPage } from './ErrorPages';

const errMsg = (e: unknown) => (e as ApiError).message ?? 'Có lỗi xảy ra.';

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className="min-w-0 text-right text-sm font-medium">{children}</dd>
    </div>
  );
}

export function TicketDetailPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const staff = user?.role !== 'employee';
  const isAdmin = user?.role === 'admin';
  const { data: t, isLoading, error } = useTicket(id);
  const comments = useComments(id);
  const categories = useCategories();
  const agents = useAgents(isAdmin);
  const update = useUpdateTicket(id);
  const addComment = useAddComment(id);
  const upload = useUploadAttachment(id);
  const fileInput = useRef<HTMLInputElement>(null);
  const [body, setBody] = useState('');
  const [internal, setInternal] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);

  if (error && (error as ApiError).status === 404) return <NotFoundPage />;
  if (error) return <EmptyState icon={EyeOff} title="Không tải được ticket" description={errMsg(error)} className="min-h-[50vh]" />;

  const patch = (b: Parameters<typeof update.mutate>[0], ok: string) =>
    update.mutate(b, { onSuccess: () => toast.success(ok), onError: (e) => toast.error(errMsg(e)) });

  const submitComment = () => {
    const text = body.trim();
    if (!text) return;
    addComment.mutate(
      { body: text, isInternal: staff && internal },
      {
        onSuccess: () => {
          setBody('');
          setInternal(false);
          toast.success('Đã gửi bình luận.');
        },
        onError: (e) => toast.error(errMsg(e)),
      },
    );
  };

  const onFiles = async (list: FileList | null) => {
    if (!list) return;
    for (const f of Array.from(list)) {
      const bad = validateFile(f);
      if (bad) {
        toast.error(bad);
        continue;
      }
      try {
        await upload.mutateAsync(f);
        toast.success(`Đã tải lên "${f.name}".`);
      } catch (e) {
        toast.error(errMsg(e));
      }
    }
    if (fileInput.current) fileInput.current.value = '';
  };

  const download = (attId: number, name: string) => api.download(`/attachments/${attId}/download`, name).catch((e) => toast.error(errMsg(e)));

  const closed = t?.status === 'closed';
  const mine = t && user && t.requester.id === user.id;
  const nextStatuses = t ? TRANSITIONS[t.status] : [];

  return (
    <div className="animate-fade-in">
      <Link to="/tickets" className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted transition-colors hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Danh sách ticket
      </Link>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        {/* Cột trái */}
        <div className="min-w-0 space-y-6">
          <Card className="p-5 sm:p-6">
            {isLoading || !t ? (
              <div className="space-y-3"><Skeleton className="h-4 w-24" /><Skeleton className="h-8 w-3/4" /><Skeleton className="h-24 w-full" /></div>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                  <span className="font-medium">{t.code}</span>
                  {t.isConfidential && <ConfidentialBadge />}
                </div>
                <h1 className="mt-2 text-2xl font-semibold leading-snug tracking-tight">{t.title}</h1>
                <p className="mt-1.5 text-[13px] text-muted">
                  {t.requester.fullName} đã tạo {timeAgo(t.createdAt)} · {formatDateTime(t.createdAt)}
                </p>
                <div className="mt-5 border-t border-line pt-5">
                  <Markdown>{t.description ?? ''}</Markdown>
                </div>
              </>
            )}
          </Card>

          <section aria-labelledby="comments-h">
            <h2 id="comments-h" className="mb-4 text-[15px] font-semibold">
              Bình luận {comments.data ? `(${comments.data.length})` : ''}
            </h2>
            {comments.isLoading ? (
              <div className="space-y-4">{[0, 1].map((i) => <Skeleton key={i} className="h-20 w-full" />)}</div>
            ) : comments.data?.length === 0 ? (
              <Card><EmptyState icon={Send} title="Chưa có bình luận" description="Hãy là người đầu tiên trao đổi về ticket này." className="py-10" /></Card>
            ) : (
              <ol className="relative space-y-4 before:absolute before:bottom-4 before:left-[1.1rem] before:top-4 before:w-px before:bg-line">
                {comments.data?.map((c) => (
                  <li key={c.id} className="relative flex gap-3">
                    <Avatar name={c.author.fullName} className="relative z-10 ring-4 ring-background" />
                    <div className={cn('min-w-0 flex-1 rounded-2xl border p-4', c.isInternal ? 'border-amber-300/70 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10' : 'border-line bg-surface shadow-card')}>
                      <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-sm font-semibold">{c.author.fullName}</span>
                        <span className="text-xs text-muted">{ROLE_LABEL[c.author.role]}</span>
                        {c.isInternal && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-500/25 dark:text-amber-200">
                            <Lock className="h-3 w-3" aria-hidden /> Nội bộ
                          </span>
                        )}
                        <time dateTime={c.createdAt} title={formatDateTime(c.createdAt)} className="ml-auto text-xs text-muted">{timeAgo(c.createdAt)}</time>
                      </div>
                      <Markdown>{c.body}</Markdown>
                    </div>
                  </li>
                ))}
              </ol>
            )}

            <Card className="mt-5 p-4">
              <label htmlFor="new-comment" className="sr-only">Nội dung bình luận</label>
              <Textarea id="new-comment" value={body} onChange={(e) => setBody(e.target.value)} placeholder={closed ? 'Ticket đã đóng, không thể bình luận.' : 'Viết bình luận… (hỗ trợ Markdown)'} maxLength={2000} disabled={closed} className={cn('min-h-[6rem]', internal && 'border-amber-400 bg-amber-50/50 dark:bg-amber-500/5')} />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                {staff ? (
                  <label className="flex cursor-pointer items-center gap-2 text-[13px]">
                    <input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} className="h-4 w-4 rounded border-line accent-[#4F46E5]" disabled={closed} />
                    <Lock className="h-3.5 w-3.5 text-muted" aria-hidden /> Bình luận nội bộ (nhân viên không thấy)
                  </label>
                ) : <span className="text-xs text-muted">{body.length}/2000</span>}
                <Button onClick={submitComment} loading={addComment.isPending} disabled={!body.trim() || closed}>
                  <Send className="h-4 w-4" aria-hidden /> Gửi
                </Button>
              </div>
            </Card>
          </section>
        </div>

        {/* Cột phải */}
        <aside className="min-w-0 space-y-6 lg:sticky lg:top-24 lg:self-start">
          <Card>
            <CardHeader title="Thông tin" />
            {isLoading || !t ? (
              <div className="space-y-3 p-5"><Skeleton className="h-5 w-full" /><Skeleton className="h-5 w-full" /><Skeleton className="h-5 w-full" /></div>
            ) : (
              <dl className="divide-y divide-line px-5 pb-3 pt-2">
                <InfoRow label="Trạng thái"><StatusBadge status={t.status} /></InfoRow>
                <InfoRow label="Ưu tiên"><PriorityBadge priority={t.priority} /></InfoRow>
                <InfoRow label="Hạn SLA"><SlaCountdown dueAt={t.dueAt} status={t.status} /></InfoRow>
                <InfoRow label="Người yêu cầu">{t.requester.fullName}</InfoRow>
                <InfoRow label="Người xử lý">{t.assignee?.fullName ?? <span className="font-normal text-muted">Chưa giao</span>}</InfoRow>
                <InfoRow label="Danh mục">{t.category?.name ?? '—'}</InfoRow>
                <InfoRow label="Phòng ban">{t.department?.name ?? '—'}</InfoRow>
                <InfoRow label="Cập nhật">{timeAgo(t.updatedAt)}</InfoRow>
              </dl>
            )}
          </Card>

          {t && !closed && (
            <Card>
              <CardHeader title="Hành động" />
              <div className="space-y-4 p-5">
                {!staff && mine && (
                  <div className="flex flex-col gap-2">
                    {t.status === 'resolved' && (
                      <Button variant="outline" loading={update.isPending} onClick={() => patch({ status: 'in_progress' }, 'Đã yêu cầu mở lại ticket.')}>Yêu cầu mở lại</Button>
                    )}
                    {(t.status === 'open' || t.status === 'resolved') && (
                      <Button variant={t.status === 'resolved' ? 'primary' : 'outline'} onClick={() => setConfirmClose(true)}>
                        {t.status === 'resolved' ? 'Xác nhận đã xong và đóng' : 'Hủy yêu cầu (đóng ticket)'}
                      </Button>
                    )}
                    {t.status !== 'open' && t.status !== 'resolved' && <p className="text-[13px] text-muted">Kỹ thuật viên đang xử lý. Bạn có thể bình luận để bổ sung thông tin.</p>}
                  </div>
                )}

                {staff && (
                  <>
                    {user?.role === 'agent' && !t.assignee && (
                      <Button className="w-full" loading={update.isPending} onClick={() => patch({ assigneeId: user.id }, 'Bạn đã nhận ticket này.')}>
                        <UserCheck className="h-4 w-4" aria-hidden /> Nhận việc
                      </Button>
                    )}
                    {user?.role === 'agent' && t.assignee?.id === user.id && (
                      <Button variant="outline" className="w-full" loading={update.isPending} onClick={() => patch({ assigneeId: null }, 'Đã trả ticket lại hàng đợi.')}>
                        <UserMinus className="h-4 w-4" aria-hidden /> Trả lại
                      </Button>
                    )}
                    {isAdmin && (
                      <label className="block space-y-1.5 text-[13px] font-medium">
                        Người xử lý
                        <Select value={t.assignee?.id ?? ''} disabled={update.isPending} onChange={(e) => patch({ assigneeId: e.target.value ? Number(e.target.value) : null }, 'Đã cập nhật người xử lý.')}>
                          <option value="">Chưa giao</option>
                          {agents.data?.map((a) => <option key={a.id} value={a.id}>{a.fullName}</option>)}
                        </Select>
                      </label>
                    )}
                    <div>
                      <p className="mb-1.5 text-[13px] font-medium">Chuyển trạng thái</p>
                      {nextStatuses.length === 0 ? <p className="text-xs text-muted">Không có bước tiếp theo.</p> : (
                        <div className="flex flex-wrap gap-2">
                          {nextStatuses.map((s: Status) => (
                            <Button key={s} size="sm" variant={s === 'resolved' ? 'primary' : 'outline'} disabled={update.isPending} onClick={() => patch({ status: s }, `Đã chuyển sang "${STATUS_LABEL[s]}".`)}>
                              {STATUS_LABEL[s]}
                            </Button>
                          ))}
                        </div>
                      )}
                    </div>
                    <label className="block space-y-1.5 text-[13px] font-medium">
                      Mức ưu tiên
                      <Select value={t.priority} disabled={update.isPending} onChange={(e) => patch({ priority: e.target.value as Priority }, 'Đã cập nhật mức ưu tiên (SLA tính lại).')}>
                        {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}
                      </Select>
                    </label>
                    <label className="block space-y-1.5 text-[13px] font-medium">
                      Danh mục
                      <Select value={t.category?.id ?? ''} disabled={update.isPending} onChange={(e) => patch({ categoryId: Number(e.target.value) }, 'Đã cập nhật danh mục.')}>
                        {!t.category && <option value="" disabled>Chọn danh mục</option>}
                        {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </Select>
                    </label>
                  </>
                )}
              </div>
            </Card>
          )}

          <Card>
            <CardHeader
              title={`Tệp đính kèm${t ? ` (${t.attachments?.length ?? 0})` : ''}`}
              action={
                t && !closed && (
                  <>
                    <input ref={fileInput} type="file" multiple className="sr-only" aria-label="Chọn tệp để đính kèm" accept=".png,.jpg,.jpeg,.pdf,.txt,.log" onChange={(e) => onFiles(e.target.files)} />
                    <Button size="sm" variant="outline" loading={upload.isPending} onClick={() => fileInput.current?.click()}>
                      <Paperclip className="h-3.5 w-3.5" aria-hidden /> Thêm
                    </Button>
                  </>
                )
              }
            />
            <div className="p-3 pt-2">
              {isLoading ? <Skeleton className="m-2 h-12" /> : t?.attachments?.length ? (
                <ul>
                  {t.attachments.map((a) => (
                    <li key={a.id}>
                      <button type="button" onClick={() => download(a.id, a.fileName)} className="group flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition-colors hover:bg-subtle">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft/60 text-brand">
                          <FileTypeIcon mime={a.mimeType} className="h-5 w-5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{a.fileName}</span>
                          <span className="text-xs text-muted">{formatBytes(a.size)} · {a.uploadedBy.fullName}</span>
                        </span>
                        <Download className="h-4 w-4 shrink-0 text-muted opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" aria-label="Tải xuống" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-3 py-6 text-center text-[13px] text-muted">Chưa có tệp đính kèm.</p>
              )}
            </div>
          </Card>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmClose}
        onOpenChange={setConfirmClose}
        title="Đóng ticket này?"
        description="Sau khi đóng, ticket không thể chỉnh sửa hay bình luận thêm."
        confirmLabel="Đóng ticket"
        danger
        loading={update.isPending}
        onConfirm={() => update.mutate({ status: 'closed' }, { onSuccess: () => { toast.success('Đã đóng ticket.'); setConfirmClose(false); }, onError: (e) => { toast.error(errMsg(e)); setConfirmClose(false); } })}
      />
    </div>
  );
}
