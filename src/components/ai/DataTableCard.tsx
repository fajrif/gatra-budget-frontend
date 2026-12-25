import { useState } from 'react';
import { Download, Loader2, Table2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import type { AiTable, AiTableColumn, AiTableRow } from '@/types';
import { formatAiCell, isNumericColumn, slugify } from '@/utils/aiAssistant';
import { exportToExcel, type ExportColumn } from '@/utils/exportUtils';
import { getErrorMessage } from '@/utils/getErrorMessage';
import { cn } from '@/lib/utils';

const humanize = (key: string): string => {
  const words = key.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
};

const exportColumns = (columns: AiTableColumn[]): ExportColumn<AiTableRow>[] =>
  columns.flatMap((col): ExportColumn<AiTableRow>[] => {
    const main: ExportColumn<AiTableRow> = {
      header: col.label,
      key: col.key,
      width: col.type === 'text' ? 36 : 18,
      numFmt: col.type === 'currency' ? '#,##0' : col.type === 'percent' ? '0.0"%"' : undefined,
      accessor: (row) => (col.type === 'month' ? formatAiCell(row[col.key] ?? null, 'month') : row[col.key]),
    };
    if (!col.sub_key) return [main];
    const subKey = col.sub_key;
    return [main, { header: humanize(subKey), key: subKey, width: 24 }];
  });

/** A table from the answer, with real numbers from the server and an Excel export. */
export const DataTableCard = ({ table }: { table: AiTable }) => {
  const { toast } = useToast();
  const [exporting, setExporting] = useState(false);

  const handleExport = async () => {
    setExporting(true);
    try {
      const rows = table.total_row ? [...table.rows, table.total_row] : table.rows;
      await exportToExcel(rows, exportColumns(table.columns), `${slugify(table.title)}.xlsx`, 'Data', {
        boldLastRow: table.total_row !== null,
      });
    } catch (error) {
      toast({ title: 'Export gagal', description: getErrorMessage(error, 'Tabel tidak bisa diekspor.'), variant: 'destructive' });
    } finally {
      setExporting(false);
    }
  };

  const renderCell = (row: AiTableRow, col: AiTableColumn, isTotal: boolean) => {
    const sub = col.sub_key ? row[col.sub_key] : null;
    return (
      <td
        key={col.key}
        className={cn(
          'px-3 py-2.5 align-top first:pl-4 last:pr-4',
          isNumericColumn(col.type) ? 'whitespace-nowrap text-right tabular-nums' : 'text-left',
          (col.type === 'date' || col.type === 'month') && 'whitespace-nowrap',
          isTotal ? 'font-semibold text-slate-900' : 'text-slate-700',
        )}
      >
        {isTotal && row[col.key] === null ? '' : formatAiCell(row[col.key] ?? null, col.type)}
        {sub !== null && sub !== undefined && sub !== '' && !isTotal && (
          <span className="block text-xs text-slate-500">{sub}</span>
        )}
      </td>
    );
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center gap-2.5 border-b border-slate-100 px-4 py-2.5">
        <Table2 className="h-4 w-4 shrink-0 text-slate-500" />
        <span className="min-w-0 truncate text-sm font-semibold text-slate-900">{table.title}</span>
        <span className="shrink-0 text-xs text-slate-500">{table.row_count} baris</span>
        <Button variant="outline" size="sm" className="ml-auto h-8 shrink-0" onClick={() => void handleExport()} disabled={exporting}>
          {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
          <span className="ml-1.5">Export Excel</span>
        </Button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="border-b border-slate-100">
              {table.columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={cn(
                    'whitespace-nowrap px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500 first:pl-4 last:pr-4',
                    isNumericColumn(col.type) ? 'text-right' : 'text-left',
                  )}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {table.rows.map((row, index) => (
              <tr key={index}>{table.columns.map((col) => renderCell(row, col, false))}</tr>
            ))}
            {table.total_row && (
              <tr className="border-t border-slate-200 bg-slate-50">
                {table.columns.map((col) => renderCell(table.total_row ?? {}, col, true))}
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {table.row_count > table.rows.length && (
        <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500">
          Menampilkan {table.rows.length} dari {table.row_count} baris.
        </p>
      )}
    </div>
  );
};
