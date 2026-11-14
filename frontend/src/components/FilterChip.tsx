import * as Menu from '@radix-ui/react-dropdown-menu';
import { Check, ChevronDown, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ChipOption {
  value: string;
  label: string;
}

/** Bộ lọc dạng chip: bấm để chọn một giá trị, có nút xóa nhanh khi đang lọc. */
export function FilterChip({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string | undefined;
  options: ChipOption[];
  onChange: (v: string | undefined) => void;
}) {
  const current = options.find((o) => o.value === value);
  return (
    <Menu.Root>
      <div
        className={cn(
          'inline-flex h-9 items-center rounded-full border text-[13px] font-medium transition-colors duration-150',
          current ? 'border-primary/40 bg-primary-soft/60 text-brand' : 'border-line bg-surface text-muted hover:border-muted/50 hover:text-foreground',
        )}
      >
        <Menu.Trigger className="inline-flex h-full items-center gap-1.5 rounded-full pl-3.5 pr-2.5">
          <span>{label}</span>
          {current && <span className="max-w-[9rem] truncate font-semibold">: {current.label}</span>}
          {!current && <ChevronDown className="h-3.5 w-3.5" aria-hidden />}
        </Menu.Trigger>
        {current && (
          <button type="button" onClick={() => onChange(undefined)} className="mr-1 rounded-full p-1.5 hover:bg-primary/10" aria-label={`Bỏ lọc ${label}`}>
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      <Menu.Portal>
        <Menu.Content
          align="start"
          sideOffset={6}
          className="z-50 min-w-[11rem] rounded-xl border border-line bg-surface p-1.5 shadow-pop data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
        >
          {options.map((o) => (
            <Menu.Item
              key={o.value}
              onSelect={() => onChange(o.value === value ? undefined : o.value)}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-[13px] outline-none data-[highlighted]:bg-subtle"
            >
              {o.label}
              {o.value === value && <Check className="h-4 w-4 text-brand" aria-hidden />}
            </Menu.Item>
          ))}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
