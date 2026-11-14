import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ArrowRight, Check, FileText, Info, Paperclip, Send } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { api, ApiError } from '@/api/client';
import { useCategories, useCreateTicket } from '@/api/hooks';
import type { Priority } from '@/api/types';
import { PriorityBadge } from '@/components/Badges';
import { FileDropzone } from '@/components/FileDropzone';
import { Markdown } from '@/components/Markdown';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field, Input, Select, Switch, Textarea } from '@/components/ui/form';
import { PRIORITIES, PRIORITY_LABEL } from '@/lib/constants';
import { cn, formatBytes } from '@/lib/utils';

const schema = z.object({
  title: z.string().trim().min(5, 'Tiêu đề tối thiểu 5 ký tự.').max(150, 'Tiêu đề tối đa 150 ký tự.'),
  categoryId: z.coerce.number({ invalid_type_error: 'Hãy chọn một danh mục.' }).int().positive('Hãy chọn một danh mục.'),
  priority: z.enum(['low', 'medium', 'high', 'urgent']),
  isConfidential: z.boolean(),
  description: z.string().trim().min(10, 'Mô tả tối thiểu 10 ký tự.').max(5000, 'Mô tả tối đa 5000 ký tự.'),
});
type Form = z.infer<typeof schema>;

const STEPS = ['Thông tin', 'Mô tả', 'Tệp đính kèm', 'Xác nhận'];
const STEP_FIELDS: (keyof Form)[][] = [['title', 'categoryId', 'priority'], ['description'], [], []];

const PRIORITY_HINT: Record<Priority, string> = {
  low: 'Không gấp, xử lý trong 3 ngày',
  medium: 'Ảnh hưởng nhẹ, xử lý trong 24 giờ',
  high: 'Ảnh hưởng công việc, xử lý trong 8 giờ',
  urgent: 'Ngưng trệ công việc, xử lý trong 4 giờ',
};

export function NewTicketPage() {
  const navigate = useNavigate();
  const categories = useCategories();
  const create = useCreateTicket();
  const [step, setStep] = useState(0);
  const [files, setFiles] = useState<File[]>([]);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);

  const { register, control, handleSubmit, trigger, getValues, setError, watch, formState: { errors } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { title: '', priority: 'medium', isConfidential: false, description: '' },
  });

  const next = async () => {
    if (await trigger(STEP_FIELDS[step])) setStep((s) => s + 1);
  };

  const submit = handleSubmit(async (v) => {
    setBusy(true);
    try {
      const ticket = await create.mutateAsync(v);
      const failed: string[] = [];
      for (const f of files) {
        try {
          await api.upload(`/tickets/${ticket.id}/attachments`, f);
        } catch {
          failed.push(f.name);
        }
      }
      if (failed.length) toast.warning(`Đã tạo ticket nhưng chưa tải được: ${failed.join(', ')}. Bạn có thể đính kèm lại trong trang chi tiết.`);
      else toast.success(`Đã tạo ticket ${ticket.code}.`);
      navigate(`/tickets/${ticket.id}`, { replace: true });
    } catch (e) {
      const err = e as ApiError;
      // Lỗi từng trường từ máy chủ: quay về bước chứa trường đó
      const fieldErrs = err.details.filter((d) => d.field in schema.shape);
      fieldErrs.forEach((d) => setError(d.field as keyof Form, { message: d.message }));
      if (fieldErrs.length) setStep(STEP_FIELDS.findIndex((fs) => fs.includes(fieldErrs[0].field as keyof Form)));
      toast.error(err.message);
      setBusy(false);
    }
  });

  const values = watch();
  const categoryName = categories.data?.find((c) => c.id === Number(values.categoryId))?.name;

  return (
    <div className="mx-auto max-w-3xl animate-fade-in">
      <Link to="/my-tickets" className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Quay lại
      </Link>
      <PageHeader title="Tạo ticket mới" description="Mô tả vấn đề càng rõ, chúng tôi xử lý càng nhanh." />

      <ol className="mb-6 flex items-center" aria-label="Các bước">
        {STEPS.map((label, i) => (
          <li key={label} className={cn('flex items-center', i < STEPS.length - 1 && 'flex-1')} aria-current={i === step ? 'step' : undefined}>
            <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold transition-colors duration-200', i < step ? 'bg-primary text-white' : i === step ? 'bg-primary-soft text-brand ring-2 ring-primary' : 'bg-subtle text-muted')}>
              {i < step ? <Check className="h-4 w-4" aria-hidden /> : i + 1}
            </span>
            <span className={cn('ml-2 hidden text-[13px] font-medium sm:block', i === step ? 'text-foreground' : 'text-muted')}>{label}</span>
            {i < STEPS.length - 1 && <span className={cn('mx-3 h-px flex-1 transition-colors duration-200', i < step ? 'bg-primary' : 'bg-line')} aria-hidden />}
          </li>
        ))}
      </ol>
      <p className="mb-3 text-[13px] font-medium text-muted sm:hidden">Bước {step + 1}/{STEPS.length}: {STEPS[step]}</p>

      <form onSubmit={(e) => (step < STEPS.length - 1 ? (e.preventDefault(), next()) : submit(e))} noValidate>
        <Card className="p-5 sm:p-7">
          {step === 0 && (
            <div className="space-y-5 animate-fade-in">
              <Field label="Tiêu đề" error={errors.title?.message} hint="Tóm tắt ngắn gọn vấn đề, ví dụ: Không in được ở máy in tầng 2.">
                {(p) => <Input {...p} maxLength={150} autoFocus {...register('title')} />}
              </Field>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Danh mục" error={errors.categoryId?.message}>
                  {(p) => (
                    <Select {...p} defaultValue="" {...register('categoryId')}>
                      <option value="" disabled>Chọn danh mục…</option>
                      {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </Select>
                  )}
                </Field>
                <Field label="Mức ưu tiên" hint={PRIORITY_HINT[values.priority]}>
                  {(p) => (
                    <Select {...p} {...register('priority')}>
                      {PRIORITIES.map((pr) => <option key={pr} value={pr}>{PRIORITY_LABEL[pr]}</option>)}
                    </Select>
                  )}
                </Field>
              </div>
              <Controller control={control} name="isConfidential" render={({ field }) => (
                <Switch checked={field.value} onChange={field.onChange} label="Ticket bảo mật" description="Chỉ bạn, kỹ thuật viên được giao và quản trị viên xem được." />
              )} />
            </div>
          )}

          {step === 1 && (
            <div className="space-y-3 animate-fade-in">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-medium">Mô tả chi tiết</span>
                <button type="button" onClick={() => setPreview((p) => !p)} className="text-[13px] font-medium text-brand hover:underline">
                  {preview ? 'Soạn thảo' : 'Xem trước'}
                </button>
              </div>
              {preview ? (
                <div className="min-h-[12rem] rounded-xl border border-line p-4">
                  {values.description.trim() ? <Markdown>{values.description}</Markdown> : <p className="text-sm text-muted">Chưa có nội dung.</p>}
                </div>
              ) : (
                <Field label="Nội dung" error={errors.description?.message} hint="Hỗ trợ Markdown: **đậm**, danh sách, `mã`. Nêu rõ: chuyện gì xảy ra, từ khi nào, đã thử gì.">
                  {(p) => <Textarea {...p} rows={10} maxLength={5000} className="min-h-[12rem]" {...register('description')} />}
                </Field>
              )}
              <p className="text-right text-xs text-muted">{values.description.length}/5000</p>
            </div>
          )}

          {step === 2 && (
            <div className="animate-fade-in">
              <p className="mb-4 flex items-start gap-2 text-[13px] text-muted"><Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />Ảnh chụp màn hình hoặc tệp log giúp kỹ thuật viên hiểu vấn đề nhanh hơn. Bước này không bắt buộc.</p>
              <FileDropzone files={files} onChange={setFiles} />
            </div>
          )}

          {step === 3 && (
            <div className="animate-fade-in">
              <h2 className="mb-4 text-[15px] font-semibold">Kiểm tra lại trước khi gửi</h2>
              <dl className="divide-y divide-line rounded-xl border border-line text-sm">
                {[
                  ['Tiêu đề', <span className="font-medium">{values.title}</span>],
                  ['Danh mục', categoryName ?? '—'],
                  ['Ưu tiên', <PriorityBadge priority={values.priority} />],
                  ['Bảo mật', values.isConfidential ? 'Có' : 'Không'],
                  ['Tệp đính kèm', files.length ? `${files.length} tệp (${formatBytes(files.reduce((s, f) => s + f.size, 0))})` : 'Không có'],
                ].map(([k, v], i) => (
                  <div key={i} className="flex items-center justify-between gap-4 px-4 py-3">
                    <dt className="text-muted">{k}</dt>
                    <dd className="text-right">{v}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-4 rounded-xl border border-line p-4">
                <p className="mb-2 flex items-center gap-1.5 text-[13px] font-medium text-muted"><FileText className="h-4 w-4" aria-hidden />Mô tả</p>
                <Markdown>{getValues('description')}</Markdown>
              </div>
              {files.length > 0 && <p className="mt-3 flex items-center gap-1.5 text-[13px] text-muted"><Paperclip className="h-4 w-4" aria-hidden />{files.map((f) => f.name).join(', ')}</p>}
            </div>
          )}
        </Card>

        <div className="mt-5 flex items-center justify-between gap-3">
          <Button variant="outline" onClick={() => setStep((s) => s - 1)} disabled={step === 0 || busy}>
            <ArrowLeft className="h-4 w-4" aria-hidden /> Quay lại
          </Button>
          {step < STEPS.length - 1 ? (
            <Button key="next" onClick={next}>Tiếp tục <ArrowRight className="h-4 w-4" aria-hidden /></Button>
          ) : (
            <Button key="submit" type="submit" loading={busy}><Send className="h-4 w-4" aria-hidden /> Gửi ticket</Button>
          )}
        </div>
      </form>
    </div>
  );
}
