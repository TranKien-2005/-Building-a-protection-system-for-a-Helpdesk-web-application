import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Skeleton } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Khóa sắp xếp gửi lên API; bỏ trống = không sắp xếp được */
  sortKey?: string;
  className?: string;
}

interface Props<T> {
  columns: Column<T>[];
  rows: T[] | undefined;
  rowKey: (row: T) => string | number;
  loading?: boolean;
  empty: ReactNode;
  sort?: { key: string; order: 'asc' | 'desc' };
  onSort?: (key: string) => void;
  /** Cho phép bấm cả dòng để mở chi tiết (liên kết thật nằm ở cột đầu để dùng được bằng bàn phím) */
  rowHref?: (row: T) => string;
  /** Hiển thị dạng thẻ trên màn hình nhỏ */
  renderCard?: (row: T) => ReactNode;
  skeletonRows?: number;
}

export function DataTable<T>({ columns, rows, rowKey, loading, empty, sort, onSort, rowHref, renderCard, skeletonRows = 6 }: Props<T>) {
  const navigate = useNavigate();
  const showEmpty = !loading && rows?.length === 0;

  if (showEmpty) return <>{empty}</>;

  return (
    <>
      {renderCard && (
        <ul className="divide-y divide-line md:hidden" aria-busy={loading}>
          {loading
            ? Array.from({ length: 4 }, (_, i) => (
                <li key={i} className="space-y-2 p-4">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                </li>
              ))
            : rows?.map((r) => <li key={rowKey(r)}>{renderCard(r)}</li>)}
        </ul>
      )}
      <div className={cn('overflow-x-auto', renderCard && 'hidden md:block')}>
        <table className="w-full min-w-[40rem] border-collapse text-left">
          <thead>
            <tr className="border-b border-line text-xs font-medium uppercase tracking-wide text-muted">
              {columns.map((c) => {
                const active = !!c.sortKey && sort?.key === c.sortKey;
                return (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={active ? (sort!.order === 'asc' ? 'ascending' : 'descending') : undefined}
                    className={cn('whitespace-nowrap px-4 py-3 font-medium', c.className)}
                  >
                    {c.sortKey && onSort ? (
                      <button
                        type="button"
                        onClick={() => onSort(c.sortKey!)}
                        className="-mx-2 inline-flex items-center gap-1 rounded-lg px-2 py-1 uppercase transition-colors hover:bg-subtle hover:text-foreground"
                      >
                        {c.header}
                        {active ? sort!.order === 'asc' ? <ArrowUp className="h-3.5 w-3.5" aria-hidden /> : <ArrowDown className="h-3.5 w-3.5" aria-hidden /> : <ChevronsUpDown className="h-3.5 w-3.5 opacity-50" aria-hidden />}
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-line" aria-busy={loading}>
            {loading
              ? Array.from({ length: skeletonRows }, (_, i) => (
                  <tr key={i}>
                    {columns.map((c) => (
                      <td key={c.key} className="px-4 py-4">
                        <Skeleton className="h-4 w-full max-w-[10rem]" />
                      </td>
                    ))}
                  </tr>
                ))
              : rows?.map((r) => (
                  <tr
                    key={rowKey(r)}
                    onClick={rowHref ? () => navigate(rowHref(r)) : undefined}
                    className={cn('transition-colors duration-150 hover:bg-subtle/60', rowHref && 'cursor-pointer')}
                  >
                    {columns.map((c) => (
                      <td key={c.key} className={cn('px-4 py-3.5 align-middle', c.className)}>
                        {c.cell(r)}
                      </td>
                    ))}
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function Pagination({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  return (
    <nav aria-label="Phân trang" className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
      <p className="text-[13px] text-muted">
        {from}–{to} / {total}
      </p>
      <div className="flex items-center gap-1">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Trang trước">
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span className="px-3 text-[13px] font-medium">
          {page} / {pages}
        </span>
        <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Trang sau">
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </nav>
  );
}
