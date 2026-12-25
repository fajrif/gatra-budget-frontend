import { CalendarRange, ChartColumn, FileSpreadsheet, Info, ReceiptText, type LucideIcon } from 'lucide-react';
import { AI_MAX_UPLOAD_MB } from '@/utils/aiAssistant';
import { AiMark } from './AiMark';

export interface Suggestion {
  title: string;
  prompt: string;
  meta: string;
  icon: LucideIcon;
  /** Needs a file: fill the composer and open the file picker instead of sending. */
  needsFile: boolean;
}

const SUGGESTIONS: Suggestion[] = [
  {
    title: 'Ringkasan bulanan',
    prompt: 'Berapa total tagihan dan pengeluaran bulan Januari 2026?',
    meta: 'Laporan bulanan · arus kas',
    icon: CalendarRange,
    needsFile: false,
  },
  {
    title: 'Invoice belum dibayar',
    prompt: 'Invoice mana saja yang masih Submit? Kelompokkan per proyek.',
    meta: 'Invoice · status Submit',
    icon: ReceiptText,
    needsFile: false,
  },
  {
    title: 'Konversi Excel ke template',
    prompt: 'Ubah rekap tagihan klien ini ke Template Invoice, lalu cek datanya.',
    meta: 'Lampirkan .xlsx / .xls / .csv',
    icon: FileSpreadsheet,
    needsFile: true,
  },
  {
    title: 'Bandingkan beban operasional',
    prompt: 'Bandingkan beban operasional 2025 dan 2026 per jenis beban.',
    meta: 'Beban operasional · per tahun',
    icon: ChartColumn,
    needsFile: false,
  },
];

interface EmptyStateProps {
  name: string;
  disabled: boolean;
  onSuggestion: (suggestion: Suggestion) => void;
}

/** The draft "Percakapan baru": greeting and four starting points. */
export const EmptyState = ({ name, disabled, onSuggestion }: EmptyStateProps) => (
  <div className="mx-auto flex max-w-[800px] flex-col items-center px-4 pb-6 pt-[6vh] text-center sm:px-6">
    <AiMark size="lg" />
    <h2 className="mt-5 text-2xl font-semibold text-slate-900">Halo, {name}. Ada yang bisa saya bantu?</h2>
    <p className="mt-2 max-w-[560px] text-[15px] leading-6 text-slate-500">
      Tanyakan data proyek, transaksi, invoice dan laporan, atau lampirkan file Excel dari klien untuk saya ubah ke template import.
    </p>
    <div className="mt-8 grid w-full gap-3 text-left sm:grid-cols-2">
      {SUGGESTIONS.map((suggestion) => (
        <button
          key={suggestion.title}
          type="button"
          disabled={disabled}
          onClick={() => onSuggestion(suggestion)}
          className="group flex gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-blue-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 disabled:opacity-60"
        >
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-700">
            <suggestion.icon className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900">{suggestion.title}</p>
            <p className="mt-1 text-sm leading-5 text-slate-600">“{suggestion.prompt}”</p>
            <p className="mt-2 text-xs text-slate-400">{suggestion.meta}</p>
          </div>
        </button>
      ))}
    </div>
    <p className="mt-6 flex items-center gap-1.5 text-xs text-slate-500">
      <Info className="h-3.5 w-3.5" />
      Excel: .xlsx, .xls, .csv · maks. {AI_MAX_UPLOAD_MB} MB · hingga 1.000 baris per import
    </p>
  </div>
);
