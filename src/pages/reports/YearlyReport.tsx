import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { reportsAPI, projectsAPI } from '@/api/endpoints';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import Select from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { Download, Settings, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatRupiah, formatRupiahShort } from '@/utils/formatters';
import { exportToExcel, type ExportColumn } from '@/utils/exportUtils';
import ColumnSettingsDialog from '@/components/dialogs/operationals/ColumnSettingsDialog';
import ExportFilenameDialog from '@/components/dialogs/operationals/ExportFilenameDialog';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { MonthlyReportBasis, MonthlyReportTotals } from '@/types';

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

type ChartMode = 'separate' | 'combined';

/** The Arus Kas tab is hidden unless the build sets this. */
const SHOW_ARUS_KAS = import.meta.env.VITE_SHOW_ARUS_KAS === 'true';

type TabKey = 'kas' | 'periode' | 'margin';

type PercentKey = 'margin_pct' | 'selisih_operasional_pct';
type ValueKey = Exclude<keyof MonthlyReportTotals, PercentKey>;

interface DetailColumn {
  key: ValueKey;
  label: string;
  /** Percentage shown beside the value, and as its own column in the export. */
  percentKey?: PercentKey;
  /** Shown in red below zero. */
  signed?: boolean;
}

interface DetailTab {
  value: TabKey;
  label: string;
  /** Which figures the server is asked for. */
  basis: MonthlyReportBasis;
  /** Excel sheet name, before the year (31 characters at most in all). */
  sheet: string;
  file: string;
  storageKey: string;
  /** In display order. Bulan is always shown. */
  columns: DetailColumn[];
}

const PENGELUARAN: DetailColumn = { key: 'pengeluaran', label: 'Pengeluaran Proyek' };
const OPERASIONAL: DetailColumn = { key: 'operasional', label: 'Beban Operasional' };
const TAGIHAN: DetailColumn = { key: 'tagihan', label: 'Tagihan' };
const PENERIMAAN: DetailColumn = { key: 'penerimaan', label: 'Penerimaan' };
const PPN: DetailColumn = { key: 'ppn', label: 'PPN' };
const PENERIMAAN_PPN: DetailColumn = { key: 'penerimaan_ppn', label: 'Penerimaan + PPN' };
const MARGIN: DetailColumn = { key: 'margin', label: 'Margin', percentKey: 'margin_pct', signed: true };

/** Choice saved before the PPN columns existed; they are switched on for it. */
const OLD_KAS_STORAGE_KEY = 'yearly_report_columns';
const KAS_STORAGE_KEY = 'yearly_report_columns_v2';
const PANEL_STORAGE_KEY = 'yearly_report_show_operational_panel';

/** Tabs of the Rincian per Bulan table: cash flow, the month each invoice is for, and margin. */
const DETAIL_TABS: DetailTab[] = [
  {
    value: 'kas',
    label: 'Arus Kas',
    basis: 'kas',
    sheet: 'Arus Kas',
    file: '',
    storageKey: KAS_STORAGE_KEY,
    columns: [
      PENGELUARAN,
      OPERASIONAL,
      { key: 'total_pengeluaran', label: 'Total Pengeluaran' },
      TAGIHAN,
      PENERIMAAN,
      PPN,
      PENERIMAAN_PPN,
      { key: 'potongan', label: 'Potongan' },
      { key: 'manajemen_fee', label: 'Manajemen Fee' },
      { key: 'selisih', label: 'Selisih', signed: true },
    ],
  },
  {
    value: 'periode',
    label: 'Periode Tagihan',
    basis: 'periode',
    sheet: 'Periode Tagihan',
    file: '-Periode-Tagihan',
    storageKey: 'yearly_report_periode_columns',
    columns: [PENGELUARAN, TAGIHAN, PENERIMAAN, PPN, PENERIMAAN_PPN, MARGIN],
  },
  {
    value: 'margin',
    label: 'Margin vs Beban Operasional',
    basis: 'periode',
    sheet: 'Margin vs Operasional',
    file: '-Margin-vs-Beban-Operasional',
    storageKey: 'yearly_report_margin_columns',
    columns: [
      OPERASIONAL,
      TAGIHAN,
      PENERIMAAN,
      MARGIN,
      { key: 'selisih_operasional', label: 'Selisih', percentKey: 'selisih_operasional_pct', signed: true },
    ],
  },
];

/** Reads one tab's saved column choice; anything missing or invalid falls back to all its columns. */
const loadColumns = (tab: DetailTab): ValueKey[] => {
  const all = tab.columns.map((c) => c.key);
  try {
    const current = localStorage.getItem(tab.storageKey);
    const old = tab.storageKey === KAS_STORAGE_KEY ? localStorage.getItem(OLD_KAS_STORAGE_KEY) : null;
    let saved: unknown = JSON.parse(current ?? old ?? 'null');
    if (Array.isArray(saved)) {
      if (current === null) saved = [...saved, PPN.key, PENERIMAAN_PPN.key];
      const chosen = saved as unknown[];
      const valid = all.filter((k) => chosen.includes(k));
      if (valid.length > 0) return valid;
    }
  } catch {
    // fall through to the default
  }
  return all;
};

const loadAllColumns = () =>
  Object.fromEntries(DETAIL_TABS.map((t) => [t.value, loadColumns(t)])) as Record<TabKey, ValueKey[]>;

/** A margin the server left empty shows as "-". */
const formatCell = (values: Partial<MonthlyReportTotals>, column: DetailColumn) => {
  const value = values[column.key];
  if (value == null) return '-';
  const percent = column.percentKey ? values[column.percentKey] : null;
  if (percent == null) return formatRupiah(value);
  return `${formatRupiah(value)} (${percent.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%)`;
};

const isNegative = (values: Partial<MonthlyReportTotals>, column: DetailColumn) =>
  column.signed === true && (values[column.key] ?? 0) < 0;

const RUPIAH_FORMAT = '"Rp" #,##0;[Red]-"Rp" #,##0';
const PERCENT_FORMAT = '0.0"%";[Red]-0.0"%"';

const currentYear = new Date().getFullYear();
const yearOptions = Array.from({ length: 7 }, (_, i) => {
  const y = currentYear - 5 + i;
  return { value: String(y), label: String(y) };
});

/**
 * Admin-only. The route is gated by ProtectedRoute adminOnly and the endpoints
 * return 403 to anyone else. This page renders the server's figures as-is and
 * does not recompute any total or margin client-side.
 */
const YearlyReport = () => {
  const [year, setYear] = useState(currentYear);
  const [projectId, setProjectId] = useState('');
  const [chartMode, setChartMode] = useState<ChartMode>('separate');
  const [columnsByTab, setColumnsByTab] = useState(loadAllColumns);
  const [showPanel, setShowPanel] = useState(() => localStorage.getItem(PANEL_STORAGE_KEY) !== 'false');
  const [showColumnSettings, setShowColumnSettings] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [selectedTab, setSelectedTab] = useState<TabKey>('periode');

  useEffect(() => {
    DETAIL_TABS.forEach((t) => localStorage.setItem(t.storageKey, JSON.stringify(columnsByTab[t.value])));
  }, [columnsByTab]);

  useEffect(() => {
    localStorage.setItem(PANEL_STORAGE_KEY, String(showPanel));
  }, [showPanel]);

  // Operational expenses belong to no project, so a project filter removes the margin tab.
  const tabs = DETAIL_TABS.filter(
    (t) => (t.value !== 'kas' || SHOW_ARUS_KAS) && (t.value !== 'margin' || !projectId),
  );
  const activeTab = tabs.find((t) => t.value === selectedTab) ?? DETAIL_TABS[1];
  const { basis } = activeTab;
  const visibleColumns = columnsByTab[activeTab.value];

  // The table and the export both read this one list, so they cannot differ.
  const shownColumns = activeTab.columns.filter((c) => visibleColumns.includes(c.key));

  const { data: projects } = useQuery({
    queryKey: ['projects-all'],
    queryFn: () => projectsAPI.getAll({ all: true }),
    select: (res) => res.data?.projects ?? [],
  });

  // The chart and the table both show the active tab. The two periode tabs share one query.
  const { data: kasMonthly, isLoading: kasLoading } = useQuery({
    queryKey: ['reports', 'monthly', { year, project_id: projectId || undefined, basis: 'kas' }],
    queryFn: () => reportsAPI.getMonthly({ year, project_id: projectId || undefined, basis: 'kas' }),
    select: (res) => ({ rows: res.data?.rows ?? [], totals: res.data?.totals }),
    enabled: basis === 'kas',
  });

  const { data: periodeMonthly, isLoading: periodeLoading } = useQuery({
    queryKey: ['reports', 'monthly', { year, project_id: projectId || undefined, basis: 'periode' }],
    queryFn: () => reportsAPI.getMonthly({ year, project_id: projectId || undefined, basis: 'periode' }),
    select: (res) => ({ rows: res.data?.rows ?? [], totals: res.data?.totals }),
    enabled: basis === 'periode',
  });

  const monthly = basis === 'kas' ? kasMonthly : periodeMonthly;
  const monthlyLoading = basis === 'kas' ? kasLoading : periodeLoading;

  const { data: operationalSummary } = useQuery({
    queryKey: ['reports', 'operational-summary', { year }],
    queryFn: () => reportsAPI.getOperationalSummary({ year }),
    select: (res) => res.data,
    enabled: !projectId,
  });

  const projectOptions = (projects ?? []).map((p) => ({ value: p.id, label: p.judul_pekerjaan }));
  const totals = monthly?.totals;

  const exportDetail = async (filename: string) => {
    const rows = monthly?.rows ?? [];
    if (rows.length === 0 || !totals) throw new Error('Tidak ada data untuk diekspor');

    type Line = { bulan: string } & Partial<MonthlyReportTotals>;
    const lines: Line[] = rows.map((r, i) => ({ bulan: MONTH_NAMES[i], ...r }));
    lines.push({ bulan: 'Total', ...totals });

    const columns: ExportColumn<Line>[] = [
      { header: 'Bulan', key: 'bulan', width: 16 },
      ...shownColumns.flatMap((c) => {
        const column: ExportColumn<Line> = {
          header: c.label,
          key: c.key,
          width: 22,
          accessor: (line) => line[c.key] ?? '-',
          numFmt: RUPIAH_FORMAT,
        };
        const { percentKey } = c;
        if (!percentKey) return [column];
        return [
          column,
          {
            header: `${c.label} %`,
            key: percentKey,
            width: 14,
            accessor: (line: Line) => line[percentKey] ?? '-',
            numFmt: PERCENT_FORMAT,
          },
        ];
      }),
    ];
    await exportToExcel(lines, columns, filename, `${activeTab.sheet} ${year}`, { boldLastRow: true });
  };

  return (
    <div className="p-4 md:p-8 bg-gradient-to-br from-slate-50 to-slate-100 min-h-screen">
      <div className="max-w-7xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Laporan Tahunan</h1>
          <p className="text-slate-500 mt-1">
            Pengeluaran (proyek dan operasional) dan penerimaan pembayaran per bulan
          </p>
        </div>

        <Card className="border-none shadow-lg bg-amber-50">
          <CardContent className="pt-6">
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 bg-amber-500 rounded-full flex items-center justify-center flex-shrink-0">
                <ShieldAlert className="w-5 h-5 text-white" />
              </div>
              <div>
                <h3 className="font-semibold text-slate-900 mb-2">Khusus Internal</h3>
                <p className="text-sm text-slate-700">
                  Laporan ini hanya terlihat oleh administrator. Pengeluaran Proyek dihitung dari Transaksi
                  per bulan transaksi; Beban Operasional dari pengeluaran di luar proyek. Filter Proyek
                  hanya menampilkan Pengeluaran Proyek, sehingga Beban Operasional tidak ikut dihitung.
                  {SHOW_ARUS_KAS && ' Tab Arus Kas menghitung Tagihan per bulan tagihan dan Penerimaan per bulan bayar.'}{' '}
                  Tab Periode Tagihan menempatkan Tagihan dan Penerimaan pada bulan periode tagihan invoice.
                  PPN adalah uang pajak yang disetor Gatra, sehingga tidak masuk Penerimaan, Margin maupun
                  Selisih.
                  Server menghitung semua angka.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-none shadow-lg">
          <CardContent className="pt-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-w-xl">
              <div>
                <Label>Tahun</Label>
                <Select
                  options={yearOptions}
                  value={String(year)}
                  onChange={(v: string) => setYear(Number(v))}
                  className="mt-1"
                />
              </div>
              <div>
                <Label>Proyek</Label>
                <Select
                  options={projectOptions}
                  value={projectId}
                  onChange={setProjectId}
                  placeholder="Semua proyek"
                  className="mt-1"
                  clearable
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-none shadow-lg">
          <CardHeader className="border-b border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                Pengeluaran vs Penerimaan {year}
                <span className="ml-2 font-normal text-slate-500">({activeTab.label})</span>
              </h2>
              <div className="inline-flex rounded-md border border-slate-200 p-0.5">
                {(
                  [
                    { value: 'separate', label: 'Terpisah' },
                    { value: 'combined', label: 'Gabungan' },
                  ] as const
                ).map((o) => (
                  <Button
                    key={o.value}
                    type="button"
                    size="sm"
                    variant={chartMode === o.value ? 'default' : 'ghost'}
                    className={chartMode === o.value ? 'bg-blue-900 hover:bg-blue-800' : ''}
                    onClick={() => setChartMode(o.value)}
                  >
                    {o.label}
                  </Button>
                ))}
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-6">
            {monthlyLoading ? (
              <div className="text-center py-8">Memuat...</div>
            ) : (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={monthly?.rows.map((r, i) => ({ ...r, label: MONTH_NAMES[i].slice(0, 3) }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis tickFormatter={(v) => formatRupiahShort(v)} tick={{ fontSize: 11 }} width={70} />
                  <Tooltip
                    formatter={(value: number) => formatRupiah(value)}
                    contentStyle={{ fontSize: 11, padding: '6px 8px', borderRadius: 6 }}
                    labelStyle={{ fontSize: 11, fontWeight: 600, marginBottom: 2 }}
                    itemStyle={{ fontSize: 11, paddingTop: 1, paddingBottom: 1 }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} iconSize={10} />
                  {chartMode === 'separate' ? (
                    <>
                      <Bar dataKey="pengeluaran" name="Pengeluaran Proyek" stackId="biaya" fill="#dc2626" />
                      <Bar
                        dataKey="operasional"
                        name="Beban Operasional"
                        stackId="biaya"
                        fill="#f59e0b"
                        radius={[4, 4, 0, 0]}
                      />
                    </>
                  ) : (
                    <Bar
                      dataKey="total_pengeluaran"
                      name="Total Pengeluaran"
                      fill="#dc2626"
                      radius={[4, 4, 0, 0]}
                    />
                  )}
                  <Bar dataKey="penerimaan" name="Penerimaan" fill="#16a34a" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="border-none shadow-lg">
          <CardHeader className="border-b border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-sm font-semibold text-slate-900">Rincian per Bulan</h2>
                <Tabs value={activeTab.value} onValueChange={(v) => setSelectedTab(v as TabKey)}>
                  <TabsList>
                    {tabs.map((t) => (
                      <TabsTrigger key={t.value} value={t.value}>
                        {t.label}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Pengaturan"
                  title="Pengaturan"
                  onClick={() => setShowColumnSettings(true)}
                >
                  <Settings className="w-4 h-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Export"
                  title="Export"
                  disabled={monthlyLoading || !totals}
                  onClick={() => setShowExport(true)}
                >
                  <Download className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-6">
            {basis === 'periode' && (
              <p className="mb-4 text-xs text-slate-500">
                Tagihan dan penerimaan dikelompokkan per bulan periode tagihan, bukan per tanggal bayar.
                Invoice SPR dihitung penuh di setiap bulan periodenya, sehingga Total dapat melebihi jumlah invoice.
                {' '}Margin = Penerimaan − Pengeluaran Proyek, hanya dihitung jika Penerimaan sama dengan Tagihan
                (selain itu "-"). Persentase dihitung terhadap Penerimaan, dan Total Margin serta Selisih hanya
                menjumlahkan bulan yang bisa dihitung.
              </p>
            )}
            {monthlyLoading ? (
              <div className="text-center py-8">Memuat...</div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Bulan</TableHead>
                      {shownColumns.map((c) => (
                        <TableHead key={c.key} className="text-right">
                          {c.label}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {monthly?.rows.map((row, i) => (
                      <TableRow key={row.month}>
                        <TableCell className="font-medium">{MONTH_NAMES[i]}</TableCell>
                        {shownColumns.map((c) => (
                          <TableCell
                            key={c.key}
                            className={`text-right whitespace-nowrap ${isNegative(row, c) ? 'text-red-600' : ''}`}
                          >
                            {formatCell(row, c)}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                  {totals && (
                    <TableFooter>
                      <TableRow>
                        <TableCell className="font-semibold">Total</TableCell>
                        {shownColumns.map((c) => (
                          <TableCell
                            key={c.key}
                            className={`text-right font-semibold whitespace-nowrap ${isNegative(totals, c) ? 'text-red-600' : ''}`}
                          >
                            {formatCell(totals, c)}
                          </TableCell>
                        ))}
                      </TableRow>
                    </TableFooter>
                  )}
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        {!projectId && showPanel && (
          <Card className="border-none shadow-lg">
            <CardHeader className="border-b border-slate-100">
              <h2 className="text-sm font-semibold text-slate-900">Beban Operasional per Jenis {year}</h2>
            </CardHeader>
            <CardContent className="pt-6">
              {(operationalSummary?.rows.length ?? 0) === 0 ? (
                <div className="text-center py-8 text-slate-500">
                  Belum ada beban operasional pada tahun ini.
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Jenis Beban</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {operationalSummary?.rows.map((r) => (
                      <TableRow key={r.operational_cost_type_id}>
                        <TableCell className="font-medium">{r.nama_biaya}</TableCell>
                        <TableCell className="text-right whitespace-nowrap">{formatRupiah(r.total)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                  <TableFooter>
                    <TableRow>
                      <TableCell className="font-semibold">Total</TableCell>
                      <TableCell className="text-right font-semibold whitespace-nowrap">
                        {formatRupiah(operationalSummary?.total ?? 0)}
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                </Table>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      <ColumnSettingsDialog
        isOpen={showColumnSettings}
        onClose={() => setShowColumnSettings(false)}
        columns={activeTab.columns}
        selected={visibleColumns}
        tabLabel={activeTab.label}
        extraOption={{ label: 'Tampilkan panel Beban Operasional per Jenis', checked: showPanel }}
        onSave={(keys, panel) => {
          setColumnsByTab((prev) => ({ ...prev, [activeTab.value]: keys as ValueKey[] }));
          setShowPanel(panel);
          setShowColumnSettings(false);
        }}
      />

      <ExportFilenameDialog
        isOpen={showExport}
        onClose={() => setShowExport(false)}
        defaultFilename={`Laporan-Tahunan-${year}${activeTab.file}`}
        onExport={exportDetail}
      />
    </div>
  );
};

export default YearlyReport;
