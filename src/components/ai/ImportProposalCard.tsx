import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CircleCheck,
  Download,
  ExternalLink,
  FileInput,
  Loader2,
  Pencil,
  TriangleAlert,
  Upload,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { useConfirm } from '@/hooks/useConfirm';
import type { AiImportIssue, AiImportJob, AiRowPatch } from '@/types';
import { formatAiCell, formatDateTime, IMPORT_KIND_META, isNumericColumn } from '@/utils/aiAssistant';
import { formatRupiah } from '@/utils/formatters';
import { getErrorMessage } from '@/utils/getErrorMessage';
import { cn } from '@/lib/utils';

interface ImportProposalCardProps {
  job: AiImportJob;
  showMapping: boolean;
  /** A newer proposal of the same job appears further down: render a one-line stub. */
  superseded: boolean;
  onApplyFix: (patches: AiRowPatch[]) => Promise<unknown>;
  onCommit: () => Promise<AiImportJob>;
  onDownload: () => Promise<void>;
}

type Pill = { tone: 'amber' | 'green' | 'red'; text: string };

const PILL_STYLE: Record<Pill['tone'], string> = {
  amber: 'bg-amber-50 text-amber-800 ring-amber-200',
  green: 'bg-green-50 text-green-700 ring-green-200',
  red: 'bg-red-50 text-red-700 ring-red-200',
};

const MappingList = ({ job }: { job: AiImportJob }) => (
  <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
    {job.mapping.map((field) => (
      <li key={field.target} className="flex flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2 text-sm">
        <span className={field.source ? 'text-slate-700' : 'italic text-slate-400'}>{field.source ?? 'tidak ada di file'}</span>
        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-label="menjadi" />
        <code className="rounded bg-blue-50 px-1.5 py-0.5 font-mono text-xs text-blue-800">{field.target}</code>
        {field.note && <span className="ml-auto text-right text-xs text-slate-500">{field.note}</span>}
      </li>
    ))}
  </ul>
);

/** Label/value rows stacked vertically (no stat boxes, per the design). */
const FactList = ({ items }: { items: { label: string; value: string; tone?: 'amber' | 'muted' }[] }) => (
  <dl className="divide-y divide-slate-100 px-4">
    {items.map((item) => (
      <div key={item.label} className="flex items-baseline justify-between gap-4 py-2 text-sm">
        <dt className="text-slate-500">{item.label}</dt>
        <dd
          className={cn(
            'text-right font-medium tabular-nums',
            item.tone === 'amber' ? 'text-amber-700' : item.tone === 'muted' ? 'text-slate-500' : 'text-slate-900',
          )}
        >
          {item.value}
        </dd>
      </div>
    ))}
  </dl>
);

const PreviewTable = ({ job }: { job: AiImportJob }) => {
  const hidden = job.total_rows - job.preview_rows.length;
  return (
    <div className="border-t border-slate-100">
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-slate-100">
              {[{ key: 'row', label: 'Baris', type: 'number' as const }, ...job.preview_columns].map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={cn(
                    'whitespace-nowrap px-2.5 py-2 text-[11px] first:pl-4 last:pr-4 font-semibold uppercase tracking-wide text-slate-500',
                    isNumericColumn(col.type) && col.key !== 'row' ? 'text-right' : 'text-left',
                  )}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {job.preview_rows.map((row) => (
              <tr key={String(row.row)}>
                <td className="py-2 pl-4 pr-2.5 tabular-nums text-slate-400">{row.row}</td>
                {job.preview_columns.map((col) => (
                  <td
                    key={col.key}
                    className={cn(
                      'px-2.5 py-2 text-slate-700 last:pr-4',
                      // A multi-month SPR period may wrap; everything else stays on one line.
                      col.type === 'month' ? 'min-w-[5.5rem]' : 'whitespace-nowrap',
                      isNumericColumn(col.type) && 'text-right tabular-nums',
                    )}
                  >
                    {formatAiCell(row[col.key] ?? null, col.type, { currencySymbol: false, compact: true })}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {hidden > 0 && (
        <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500">+ {hidden} baris lainnya ada di file unduhan</p>
      )}
    </div>
  );
};

const IssueItem = ({ issue, busy, onFix }: { issue: AiImportIssue; busy: boolean; onFix: () => void }) => (
  <li className="flex flex-col gap-3 rounded-lg border border-amber-200 bg-white p-3 sm:flex-row sm:items-start">
    <div className="min-w-0 flex-1">
      <div className="flex items-center gap-2">
        <span className="text-sm font-semibold text-slate-900">Baris {issue.row}</span>
        <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600">{issue.field}</code>
      </div>
      <p className="mt-1 text-sm text-slate-600">{issue.message}</p>
    </div>
    {issue.fix && (
      <Button variant="outline" size="sm" className="h-8 shrink-0" disabled={busy} onClick={onFix}>
        {busy && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
        {issue.fix.label}
      </Button>
    )}
  </li>
);

/**
 * An Excel file mapped to an import template: what was mapped, what still
 * needs fixing, and the download / "Upload ke Sistem" actions. Uploading only
 * happens here, after the user confirms; the assistant itself cannot upload.
 */
export const ImportProposalCard = ({ job, showMapping, superseded, onApplyFix, onCommit, onDownload }: ImportProposalCardProps) => {
  const confirm = useConfirm();
  const { toast } = useToast();
  const [fixing, setFixing] = useState<number | null>(null);
  const [downloading, setDownloading] = useState(false);
  const meta = IMPORT_KIND_META[job.kind];

  if (superseded) {
    return (
      <div className="flex items-center gap-2.5 rounded-xl border border-dashed border-slate-300 bg-white/60 px-4 py-2.5 text-sm text-slate-500">
        <FileInput className="h-4 w-4 shrink-0" />
        <span className="truncate">Hasil Mapping · {meta.template}</span>
        <span className="ml-auto shrink-0 text-xs">diperbarui di bawah</span>
      </div>
    );
  }

  const blocking = job.issues.length > 0 && job.status !== 'committed';
  const committed = job.status === 'committed';
  const committing = job.status === 'committing';
  const failed = job.status === 'failed';
  const issueRows = job.issue_rows;
  const unlisted = job.issue_count - job.issues.length;
  const created = job.dry_run?.created ?? 0;
  const updated = job.dry_run?.updated ?? 0;

  const pill: Pill = committed
    ? { tone: 'green', text: 'Sudah diupload' }
    : failed
      ? { tone: 'red', text: 'Upload ditolak' }
      : blocking
        ? { tone: 'amber', text: `${issueRows} baris perlu diperbaiki` }
        : { tone: 'green', text: 'Siap diupload' };

  const title = blocking ? `Hasil Mapping · ${meta.template}` : `${meta.template} · ${job.total_rows} baris`;
  const subtitle = committed && job.result
    ? `${formatDateTime(job.result.committed_at)} · ${job.result.committed_by}`
    : blocking
      ? `${job.source_filename} · sheet ${job.sheet} · ${job.total_rows} baris`
      : job.source_filename;

  const handleFix = async (issue: AiImportIssue, index: number) => {
    if (!issue.fix) return;
    setFixing(index);
    try {
      await onApplyFix(issue.fix.patches);
    } catch (error) {
      toast({ title: 'Perbaikan gagal', description: getErrorMessage(error, 'Baris belum diperbaiki.'), variant: 'destructive' });
    } finally {
      setFixing(null);
    }
  };

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await onDownload();
    } catch (error) {
      toast({ title: 'Unduhan gagal', description: getErrorMessage(error, 'File belum bisa diunduh.'), variant: 'destructive' });
    } finally {
      setDownloading(false);
    }
  };

  const handleCommit = async () => {
    const keys = job.dry_run?.updated_keys ?? [];
    const parts = [`${created} ${meta.noun} baru akan dibuat`];
    if (updated > 0) {
      parts.push(`${updated} ${meta.noun} yang sudah ada${keys.length ? ` (${keys.join(', ')})` : ''} akan diperbarui`);
    }
    const ok = await confirm({
      title: `Upload ${job.total_rows} ${meta.noun} ke sistem?`,
      message: `${parts.join(' dan ')} di modul ${meta.module}. Data diupload atas nama Anda.`,
      variant: 'default',
      confirmText: 'Ya, upload',
      cancelText: 'Batal',
    });
    if (!ok) return;
    try {
      const result = await onCommit();
      toast({
        title: 'Upload berhasil',
        description: `${result.result?.created ?? 0} ${meta.noun} dibuat, ${result.result?.updated ?? 0} diperbarui.`,
        variant: 'success',
      });
    } catch (error) {
      toast({ title: 'Upload gagal', description: getErrorMessage(error, 'Tidak ada data yang disimpan.'), variant: 'destructive' });
    }
  };

  const facts = blocking
    ? [
        { label: 'Siap', value: `${job.total_rows - issueRows} baris` },
        { label: 'Perlu diperbaiki', value: `${issueRows} baris`, tone: 'amber' as const },
        { label: 'Cek ke sistem', value: `${created} baru, ${updated} diperbarui` },
      ]
    : [
        { label: 'Baru', value: `${created} ${meta.noun}` },
        { label: 'Diperbarui', value: `${updated} ${meta.noun}` },
        ...(job.total_amount !== null ? [{ label: 'Total nilai', value: formatRupiah(job.total_amount) }] : []),
      ];

  return (
    <div className="space-y-3">
      {showMapping && <MappingList job={job} />}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-start gap-3 px-4 py-3">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-700">
            <FileInput className="h-[18px] w-[18px]" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-900">{title}</p>
            <p className="truncate text-xs text-slate-500">{subtitle}</p>
          </div>
          <span className={cn('shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1', PILL_STYLE[pill.tone])}>
            {pill.text}
          </span>
        </div>

        {committed && job.result ? (
          <div className="border-t border-slate-100 px-4 py-3">
            <p className="text-sm font-semibold text-slate-900">
              {job.result.created} {meta.noun} dibuat · {job.result.updated} diperbarui
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Job ini sudah diupload, jadi tombol upload tidak tersedia lagi agar data tidak masuk dua kali.
            </p>
          </div>
        ) : (
          <div className="border-t border-slate-100">
            <FactList items={facts} />
          </div>
        )}

        {!committed && !blocking && job.applied_fixes.length > 0 && (
          <div className="border-t border-slate-100 px-4 py-3">
            <p className="text-xs font-medium text-slate-500">Diperbaiki</p>
            <ul className="mt-1.5 space-y-1">
              {job.applied_fixes.map((fix) => (
                <li key={`${fix.row}-${fix.description}`} className="flex items-center gap-2 text-sm text-slate-700">
                  <Pencil className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span>
                    Baris {fix.row} · <span className="font-mono text-xs">{fix.description}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {blocking && <PreviewTable job={job} />}

        {blocking && (
          <div className="border-t border-amber-200 bg-amber-50/70 px-4 py-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-amber-900">
              <TriangleAlert className="h-4 w-4" />
              Perlu diperbaiki
            </p>
            <ul className="mt-2 space-y-2">
              {job.issues.map((issue, index) => (
                <IssueItem
                  key={`${issue.row}-${issue.field}`}
                  issue={issue}
                  busy={fixing === index}
                  onFix={() => void handleFix(issue, index)}
                />
              ))}
            </ul>
            {unlisted > 0 && (
              <p className="mt-2 text-xs text-amber-900">+ {unlisted} masalah lainnya tidak ditampilkan. Minta saya merincinya.</p>
            )}
          </div>
        )}

        {failed && job.errors.length > 0 && (
          <div className="border-t border-red-200 bg-red-50/70 px-4 py-3">
            <p className="text-sm font-semibold text-red-800">Ditolak oleh sistem, tidak ada data yang disimpan</p>
            <ul className="mt-1.5 space-y-1 text-sm text-red-700">
              {job.errors.map((error) => (
                <li key={`${error.row}-${error.field}`}>
                  Baris {error.row} · <span className="font-mono text-xs">{error.field}</span>: {error.message}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 px-4 py-3">
          {committed ? (
            <>
              <Link
                to={meta.path}
                className="inline-flex h-9 items-center rounded-md border border-input bg-background px-3 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                Buka halaman {meta.module}
              </Link>
              <Button size="sm" className="ml-auto h-9" disabled>
                <CircleCheck className="mr-1.5 h-3.5 w-3.5" />
                Sudah diupload
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" size="sm" className="h-9" disabled={downloading || !job.output_file} onClick={() => void handleDownload()}>
                {downloading ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Download className="mr-1.5 h-3.5 w-3.5" />}
                Unduh Excel
              </Button>
              {blocking && (
                <span className="text-xs text-slate-500">
                  Perbaiki {issueRows} baris dulu, atau minta saya mengecualikannya.
                </span>
              )}
              <Button
                size="sm"
                className="ml-auto h-9 bg-blue-900 hover:bg-blue-800"
                disabled={blocking || committing}
                onClick={() => void handleCommit()}
              >
                {committing ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Upload className="mr-1.5 h-3.5 w-3.5" />}
                {committing ? 'Mengupload…' : 'Upload ke Sistem'}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
