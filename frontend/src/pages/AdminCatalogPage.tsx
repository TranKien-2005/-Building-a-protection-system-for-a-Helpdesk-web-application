import { Building2, Plus, Tags } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { ApiError } from '@/api/client';
import { useAdminCategories, useCreateCategory, useCreateDepartment, useDepartments } from '@/api/hooks';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, Skeleton } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/form';

function AddForm({ label, placeholder, busy, onAdd }: { label: string; placeholder: string; busy: boolean; onAdd: (name: string, done: () => void, fail: (m: string) => void) => void }) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string>();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (n.length < 2) return setError('Tên tối thiểu 2 ký tự.');
    setError(undefined);
    onAdd(n, () => setName(''), setError);
  };
  return (
    <form onSubmit={submit} noValidate className="flex items-start gap-2 border-b border-line p-4">
      <Field label={label} error={error} className="flex-1">
        {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} placeholder={placeholder} maxLength={80} />}
      </Field>
      <Button type="submit" loading={busy} className="mt-[1.65rem]"><Plus className="h-4 w-4" aria-hidden />Thêm</Button>
    </form>
  );
}

export function AdminCatalogPage() {
  const deps = useDepartments();
  const cats = useAdminCategories();
  const addDep = useCreateDepartment();
  const addCat = useCreateCategory();
  const fail = (e: unknown, f: (m: string) => void) => f((e as ApiError).message);

  const skeleton = <div className="space-y-2 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-10 w-full" />)}</div>;

  return (
    <div className="animate-fade-in">
      <PageHeader title="Phòng ban & danh mục" description="Danh mục dùng để phân loại ticket; phòng ban quyết định phạm vi xem của kỹ thuật viên." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Phòng ban" className="pb-4" />
          <AddForm label="Thêm phòng ban" placeholder="Ví dụ: Pháp chế" busy={addDep.isPending} onAdd={(n, done, f) => addDep.mutate(n, { onSuccess: () => { toast.success(`Đã thêm phòng ban "${n}".`); done(); }, onError: (e) => fail(e, f) })} />
          {deps.isLoading ? skeleton : deps.data?.length ? (
            <ul className="divide-y divide-line">
              {deps.data.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                  <span className="flex items-center gap-3 font-medium"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-soft/60 text-brand"><Building2 className="h-4 w-4" aria-hidden /></span>{d.name}</span>
                  <span className="text-[13px] text-muted">{d.userCount} người</span>
                </li>
              ))}
            </ul>
          ) : <EmptyState icon={Building2} title="Chưa có phòng ban" description="Thêm phòng ban đầu tiên ở ô phía trên." />}
        </Card>

        <Card>
          <CardHeader title="Danh mục ticket" className="pb-4" />
          <AddForm label="Thêm danh mục" placeholder="Ví dụ: Bảo mật" busy={addCat.isPending} onAdd={(n, done, f) => addCat.mutate(n, { onSuccess: () => { toast.success(`Đã thêm danh mục "${n}".`); done(); }, onError: (e) => fail(e, f) })} />
          {cats.isLoading ? skeleton : cats.data?.length ? (
            <ul className="divide-y divide-line">
              {cats.data.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                  <span className="flex items-center gap-3 font-medium"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300"><Tags className="h-4 w-4" aria-hidden /></span>{c.name}</span>
                  <span className="text-[13px] text-muted">{c.ticketCount} ticket</span>
                </li>
              ))}
            </ul>
          ) : <EmptyState icon={Tags} title="Chưa có danh mục" description="Thêm danh mục để nhân viên chọn khi tạo ticket." />}
        </Card>
      </div>
    </div>
  );
}
