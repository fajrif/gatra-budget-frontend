import { ArrowRight } from 'lucide-react';
import type { AiImportJob, AiMappingField } from '@/types';
import { formatAiCell, isNumericColumn } from '@/utils/aiAssistant';
import { cn } from '@/lib/utils';

/* Pieces of a mapped import shown by the chat card and the Template Mapping page. */

/** Source column -> template key, one line per template column. */
export const MappingList = ({ fields }: { fields: AiMappingField[] }) => (
  <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
    {fields.map((field) => (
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
export const FactList = ({ items }: { items: { label: string; value: string; tone?: 'amber' | 'muted' }[] }) => (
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

/** The first rows of a mapped job, numbered as in the source sheet. */
export const PreviewTable = ({ job, hiddenNote = 'ada di file unduhan' }: { job: AiImportJob; hiddenNote?: string }) => {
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
        <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500">+ {hidden} baris lainnya {hiddenNote}</p>
      )}
    </div>
  );
};
