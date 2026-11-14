import { FileText, ImageIcon, Paperclip, UploadCloud, X, File as FileIcon } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { UPLOAD_MAX_BYTES, UPLOAD_MAX_FILES, UPLOAD_TYPES } from '@/lib/constants';
import { cn, formatBytes } from '@/lib/utils';

const ALLOWED_EXT = Object.values(UPLOAD_TYPES).flat();

/** Kiểm tra phía client (back-end vẫn kiểm tra lại). Trả về thông báo lỗi hoặc null. */
export function validateFile(f: File): string | null {
  const ext = f.name.slice(f.name.lastIndexOf('.')).toLowerCase();
  if (!UPLOAD_TYPES[f.type]?.includes(ext)) return `"${f.name}": loại tệp không được hỗ trợ.`;
  if (f.size > UPLOAD_MAX_BYTES) return `"${f.name}": vượt quá ${formatBytes(UPLOAD_MAX_BYTES)}.`;
  if (f.size === 0) return `"${f.name}": tệp rỗng.`;
  return null;
}

export function FileTypeIcon({ mime, className }: { mime: string; className?: string }) {
  const Icon = mime.startsWith('image/') ? ImageIcon : mime === 'application/pdf' || mime === 'text/plain' ? FileText : FileIcon;
  return <Icon className={className} aria-hidden />;
}

function Preview({ file }: { file: File }) {
  const url = useMemo(() => (file.type.startsWith('image/') ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => (url ? URL.revokeObjectURL(url) : undefined), [url]);
  return url ? (
    <img src={url} alt="" className="h-11 w-11 rounded-lg border border-line object-cover" />
  ) : (
    <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-subtle text-muted">
      <FileTypeIcon mime={file.type} className="h-5 w-5" />
    </span>
  );
}

export function FileDropzone({ files, onChange }: { files: File[]; onChange: (f: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  const add = (list: FileList | null) => {
    if (!list) return;
    const errs: string[] = [];
    const next = [...files];
    for (const f of Array.from(list)) {
      const err = validateFile(f);
      if (err) errs.push(err);
      else if (next.length >= UPLOAD_MAX_FILES) errs.push(`Tối đa ${UPLOAD_MAX_FILES} tệp mỗi ticket.`);
      else if (!next.some((x) => x.name === f.name && x.size === f.size)) next.push(f);
    }
    setErrors([...new Set(errs)]);
    onChange(next);
  };

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          add(e.dataTransfer.files);
        }}
        className={cn(
          'flex flex-col items-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors duration-150',
          over ? 'border-primary bg-primary-soft/50' : 'border-line bg-surface hover:border-muted/50',
        )}
      >
        <UploadCloud className="mb-3 h-9 w-9 text-brand" aria-hidden />
        <p className="font-medium">Kéo thả tệp vào đây</p>
        <p className="mt-1 text-xs text-muted">
          PNG, JPG, PDF, TXT, LOG · tối đa {formatBytes(UPLOAD_MAX_BYTES)} mỗi tệp · {UPLOAD_MAX_FILES} tệp
        </p>
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="mt-4 inline-flex h-9 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-[13px] font-medium shadow-sm transition-colors hover:bg-subtle"
        >
          <Paperclip className="h-4 w-4" aria-hidden /> Chọn tệp
        </button>
        <input
          ref={input}
          type="file"
          multiple
          accept={ALLOWED_EXT.join(',')}
          className="sr-only"
          aria-label="Chọn tệp đính kèm"
          onChange={(e) => {
            add(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      {errors.length > 0 && (
        <ul role="alert" className="mt-3 space-y-1 text-xs font-medium text-red-600 dark:text-red-400">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}

      {files.length > 0 && (
        <ul className="mt-4 space-y-2">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-2.5 animate-fade-in">
              <Preview file={f} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{f.name}</p>
                <p className="text-xs text-muted">{formatBytes(f.size)}</p>
              </div>
              <button
                type="button"
                onClick={() => onChange(files.filter((_, j) => j !== i))}
                className="rounded-lg p-2 text-muted transition-colors hover:bg-subtle hover:text-foreground"
                aria-label={`Bỏ tệp ${f.name}`}
              >
                <X className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
