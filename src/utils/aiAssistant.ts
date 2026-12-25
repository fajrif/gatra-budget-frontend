import { format, isSameDay, isSameYear, subDays } from 'date-fns';
import { id } from 'date-fns/locale';
import type { AiCellValue, AiColumnType, ImportKind, AiEffort } from '@/types';
import { formatDate, formatRupiah, formatRupiahNoSymbol } from '@/utils/formatters';

export const AI_MAX_UPLOAD_MB = 10;
export const AI_ACCEPTED_EXTENSIONS = ['xlsx', 'xls', 'csv'] as const;
export const AI_ACCEPT_ATTRIBUTE = '.xlsx,.xls,.csv';
export const AI_EFFORT_OPTIONS: readonly { value: AiEffort; label: string }[] = [
  { value: 'low', label: 'Cepat' },
  { value: 'medium', label: 'Normal' },
  { value: 'high', label: 'Teliti' },
  { value: 'xhigh', label: 'Sangat teliti' },
  { value: 'max', label: 'Maksimal' },
];
const AI_EFFORT_KEY = 'ai-effort';

export const isAiEffort = (value: string | null): value is AiEffort =>
  AI_EFFORT_OPTIONS.some((option) => option.value === value);

/** The effort chosen last in this browser; 'low' (the service default) until one is chosen. */
export const readAiEffort = (): AiEffort => {
  const stored = localStorage.getItem(AI_EFFORT_KEY);
  return isAiEffort(stored) ? stored : 'low';
};

export const saveAiEffort = (effort: AiEffort) => localStorage.setItem(AI_EFFORT_KEY, effort);

const fileExtension = (filename: string): string => {
  const dot = filename.lastIndexOf('.');
  return dot === -1 ? '' : filename.slice(dot + 1).toLowerCase();
};

/** Why a file cannot be attached, or null when it can. */
export const validateAiFile = (file: File): string | null => {
  const ext = fileExtension(file.name);
  if (ext === 'xlsm') return 'Format .xlsm tidak didukung (berisi macro). Simpan sebagai .xlsx.';
  if (!(AI_ACCEPTED_EXTENSIONS as readonly string[]).includes(ext)) {
    return ext
      ? `Format .${ext} tidak didukung. Gunakan .xlsx, .xls atau .csv.`
      : 'File tanpa ekstensi tidak didukung. Gunakan .xlsx, .xls atau .csv.';
  }
  if (file.size > AI_MAX_UPLOAD_MB * 1024 * 1024) {
    return `Ukuran file lebih dari ${AI_MAX_UPLOAD_MB} MB.`;
  }
  return null;
};

export const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString('id-ID', { maximumFractionDigits: 1 })} MB`;
};

const toDate = (iso: string): Date => new Date(iso);

/** "09.41" */
export const formatClock = (iso: string): string => format(toDate(iso), 'HH.mm');

/** "Hari ini, 09.46", "Kemarin, 16.20", "18 Des" or "18 Des 2025". */
export const formatRelativeDay = (iso: string, now: Date = new Date()): string => {
  const date = toDate(iso);
  if (isSameDay(date, now)) return `Hari ini, ${formatClock(iso)}`;
  if (isSameDay(date, subDays(now, 1))) return `Kemarin, ${formatClock(iso)}`;
  return format(date, isSameYear(date, now) ? 'd MMM' : 'd MMM yyyy', { locale: id });
};

/** "Dimulai hari ini, 09.41", "Dimulai kemarin, 16.20" or "Dimulai 18 Des 2026, 10.02". */
export const formatStartedAt = (iso: string, now: Date = new Date()): string => {
  const date = toDate(iso);
  if (isSameDay(date, now)) return `Dimulai hari ini, ${formatClock(iso)}`;
  if (isSameDay(date, subDays(now, 1))) return `Dimulai kemarin, ${formatClock(iso)}`;
  return `Dimulai ${format(date, 'd MMM yyyy', { locale: id })}, ${formatClock(iso)}`;
};

/** "23 Des 2026, 09.52" */
export const formatDateTime = (iso: string): string =>
  `${format(toDate(iso), 'd MMM yyyy', { locale: id })}, ${formatClock(iso)}`;

const formatMonth = (value: string, short: boolean): string =>
  value
    .split(',')
    .map((month) => month.trim())
    .filter(Boolean)
    .map((month) => (/^\d{4}-\d{2}$/.test(month) ? formatDate(`${month}-01`, short ? 'MMM yyyy' : 'MMMM yyyy') : month))
    .join(', ');

export interface CellFormatOptions {
  /** false: "190.000.000" for a column whose header already says "(Rp)". */
  currencySymbol?: boolean;
  /** Compact dates and months ("7 Feb 26", "Mar 2026") for narrow tables. */
  compact?: boolean;
}

/** Display text of one table cell. Currency drops "Rp" when the column header already says it. */
export const formatAiCell = (value: AiCellValue, type: AiColumnType, options: CellFormatOptions = {}): string => {
  if (value === null || value === '') return '-';
  switch (type) {
    case 'currency':
      return options.currencySymbol === false ? formatRupiahNoSymbol(value) : formatRupiah(value);
    case 'number':
      return typeof value === 'number' ? value.toLocaleString('id-ID') : value;
    case 'percent':
      return typeof value === 'number' ? `${value.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%` : value;
    case 'date':
      return formatDate(String(value), options.compact ? 'd MMM yy' : 'd MMM yyyy');
    case 'month':
      return formatMonth(String(value), options.compact === true);
    case 'text':
      return String(value);
  }
};

export const isNumericColumn = (type: AiColumnType): boolean =>
  type === 'currency' || type === 'number' || type === 'percent';

export interface HighlightSegment {
  text: string;
  match: boolean;
}

/** Splits text into plain and matching parts (case-insensitive) for <mark> highlighting. */
export const highlightSegments = (text: string, query: string): HighlightSegment[] => {
  const q = query.trim().toLowerCase();
  if (!q) return [{ text, match: false }];
  const segments: HighlightSegment[] = [];
  const lower = text.toLowerCase();
  let start = 0;
  let found = lower.indexOf(q, start);
  while (found !== -1) {
    if (found > start) segments.push({ text: text.slice(start, found), match: false });
    segments.push({ text: text.slice(found, found + q.length), match: true });
    start = found + q.length;
    found = lower.indexOf(q, start);
  }
  if (start < text.length) segments.push({ text: text.slice(start), match: false });
  return segments;
};

export interface ImportKindMeta {
  /** "Template Invoice" */
  template: string;
  /** Lower-case noun for counts: "12 invoice dibuat". */
  noun: string;
  /** Module the rows land in: "modul Invoice". */
  module: string;
  /** Page that lists the imported rows. */
  path: string;
}

export const IMPORT_KIND_META: Record<ImportKind, ImportKindMeta> = {
  projects: { template: 'Template Proyek', noun: 'proyek', module: 'Proyek', path: '/projects' },
  transactions: { template: 'Template Transaksi', noun: 'transaksi', module: 'Transaksi', path: '/transactions' },
  cost_operations: {
    template: 'Template Beban Operasional',
    noun: 'beban operasional',
    module: 'Beban Operasional',
    path: '/transactions',
  },
  invoices: { template: 'Template Invoice', noun: 'invoice', module: 'Invoice', path: '/invoices' },
};

/** "Rekap Tagihan.xlsx" -> "rekap-tagihan" (file names of exports). */
export const slugify = (text: string): string =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'data';
