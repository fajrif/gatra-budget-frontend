import { FileSpreadsheet, FileX2, Loader2, X } from 'lucide-react';
import type { AiFileRef } from '@/types';
import { formatFileSize } from '@/utils/aiAssistant';
import { cn } from '@/lib/utils';

const fileMeta = (file: AiFileRef): string =>
  [formatFileSize(file.size_bytes), file.sheet_count ? `${file.sheet_count} sheet` : null].filter(Boolean).join(' · ');

/** An attached Excel file, as shown above the user's message. */
export const FileCard = ({ file, className }: { file: AiFileRef; className?: string }) => (
  <div className={cn('flex max-w-xs items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5', className)}>
    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-green-50 text-green-700">
      <FileSpreadsheet className="h-5 w-5" />
    </div>
    <div className="min-w-0">
      <p className="truncate text-sm font-medium text-slate-900" title={file.filename}>
        {file.filename}
      </p>
      <p className="text-xs text-slate-500">{fileMeta(file)}</p>
    </div>
  </div>
);

export type Attachment =
  | { status: 'uploading'; name: string }
  | { status: 'ready'; file: AiFileRef }
  | { status: 'rejected'; name: string; message: string };

/** The file waiting in the composer: uploading, ready to send, or rejected with the reason. */
export const AttachmentChip = ({ attachment, onRemove }: { attachment: Attachment; onRemove: () => void }) => {
  const rejected = attachment.status === 'rejected';
  const name = attachment.status === 'ready' ? attachment.file.filename : attachment.name;
  return (
    <div
      className={cn(
        'inline-flex max-w-full items-center gap-3 rounded-xl border px-3 py-2',
        rejected ? 'border-red-200 bg-red-50' : 'border-slate-200 bg-slate-50',
      )}
    >
      <div
        className={cn(
          'grid h-8 w-8 shrink-0 place-items-center rounded-lg',
          rejected ? 'bg-red-100 text-red-600' : 'bg-green-50 text-green-700',
        )}
      >
        {attachment.status === 'uploading' ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : rejected ? (
          <FileX2 className="h-4 w-4" />
        ) : (
          <FileSpreadsheet className="h-4 w-4" />
        )}
      </div>
      <div className="min-w-0">
        <p className={cn('truncate text-sm font-medium', rejected ? 'text-red-800' : 'text-slate-900')} title={name}>
          {name}
        </p>
        <p className={cn('text-xs', rejected ? 'text-red-700' : 'text-slate-500')}>
          {attachment.status === 'uploading' && 'Mengunggah…'}
          {attachment.status === 'ready' && fileMeta(attachment.file)}
          {attachment.status === 'rejected' && attachment.message}
        </p>
      </div>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Lepas ${name}`}
        className={cn(
          'grid h-6 w-6 shrink-0 place-items-center rounded-md transition-colors',
          rejected ? 'text-red-500 hover:bg-red-100' : 'text-slate-400 hover:bg-slate-200 hover:text-slate-700',
        )}
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};
