/*
 * Mock answers of the AI Assistant, built from the demo data (`./seed.sh demo`)
 * so the numbers match what the app's own pages show. Typed with the real
 * contract types (instead of .json files) so the compiler checks every shape.
 */
import type { AiImportJob, AiPart, AiTable, AiTableColumn, AiTableRow } from '@/types';

/** One step of a scripted answer: the part as it ends up stored. */
export type ScriptPart = AiPart;

export const tool = (id: string, name: string, label: string, status: 'done' | 'forbidden' = 'done'): ScriptPart => ({
  type: 'tool',
  id,
  name,
  label,
  status,
});

export const text = (value: string): ScriptPart => ({ type: 'text', text: value });

const table = (value: AiTable): ScriptPart => ({ type: 'table', table: value });

// --- Data questions --------------------------------------------------------

export const answerMonthlySummary = (): ScriptPart[] => [
  tool('t-inv', 'list_invoices', 'Data invoice · Jan 2026'),
  tool('t-rep', 'get_monthly_report', 'Laporan bulanan 2026'),
  tool('t-trx', 'list_transactions', 'Transaksi · Jan 2026'),
  text(
    'Ringkasan **Januari 2026** dengan basis arus kas, sama seperti tab Arus Kas di Laporan Tahunan:\n\n' +
      '- **Tagihan: Rp 180.000.000**  \n  Satu invoice terbit di Januari: DEMO-SMU1-12, untuk periode Desember 2025.\n' +
      '- **Pengeluaran: Rp 368.010.000**  \n  Rp 341.250.000 dari 12 transaksi proyek, ditambah beban operasional Rp 26.760.000.\n' +
      '- **Penerimaan: Rp 520.000.000**  \n  Tiga invoice dibayar di Januari, jadi selisih kas bulan ini **+Rp 151.990.000**.\n\n' +
      'Rincian pengeluarannya:',
  ),
  table({
    id: 'tbl-jan-2026',
    title: 'Pengeluaran Januari 2026',
    columns: [
      { key: 'pos', label: 'Pos', type: 'text', sub_key: 'keterangan' },
      { key: 'transaksi', label: 'Transaksi', type: 'number' },
      { key: 'total', label: 'Total', type: 'currency' },
    ],
    rows: [
      { pos: 'Pengadaan TAD Sumbar Jan-Feb 2026', keterangan: 'SP2K/DEMO/2026/001', transaksi: 6, total: 175000000 },
      { pos: 'Jasa EOS Sumut Jan-Jun 2026', keterangan: 'SP2K/DEMO/2026/004', transaksi: 6, total: 166250000 },
      { pos: 'Beban operasional', keterangan: 'Sewa kantor, konsumsi, listrik & air, transportasi, ATK', transaksi: 5, total: 26760000 },
    ],
    total_row: { pos: 'Total', keterangan: null, transaksi: 17, total: 368010000 },
    row_count: 3,
  }),
  text(
    'Catatan: tagihan untuk **periode** Januari 2026 baru terbit di Februari (DEMO-SBR1-01 dan DEMO-SMU2-01, total Rp 390.000.000). ' +
      'Angka itu muncul di tab Periode Tagihan, bukan di Arus Kas.\n\n' +
      'Mau saya rinci pengeluaran proyek per jenis biaya, atau bandingkan dengan Februari?',
  ),
];

const UNPAID_COLUMNS: AiTableColumn[] = [
  { key: 'no_invoice', label: 'No Invoice', type: 'text' },
  { key: 'proyek', label: 'Proyek', type: 'text', sub_key: 'no_sp2k' },
  { key: 'tgl_tagihan', label: 'Tgl Tagihan', type: 'date' },
  { key: 'periode', label: 'Periode', type: 'month' },
  { key: 'nilai', label: 'Nilai', type: 'currency' },
];

const UNPAID_ROWS: AiTableRow[] = [
  {
    no_invoice: 'DEMO-SMU3-03',
    nama: 'Tagihan Jasa EOS Sumut periode September 2026',
    proyek: 'Jasa EOS Sumut Jul-Des 2026',
    no_sp2k: 'SP2K/DEMO/2026/005',
    tgl_tagihan: '2026-10-07',
    periode: '2026-09',
    nilai: 190000000,
  },
  {
    no_invoice: 'DEMO-SBR3-05',
    nama: 'Tagihan Pengadaan TAD Sumbar periode September 2026',
    proyek: 'Pengadaan TAD Sumbar Mei-Okt 2026',
    no_sp2k: 'SP2K/DEMO/2026/003',
    tgl_tagihan: '2026-10-09',
    periode: '2026-09',
    nilai: 200000000,
  },
  {
    no_invoice: 'DEMO-BTM1-07',
    nama: 'Tagihan Pengadaan TAD Batam periode September 2026',
    proyek: 'Pengadaan TAD Batam Mar-Des 2026',
    no_sp2k: 'SP2K/DEMO/2026/006',
    tgl_tagihan: '2026-10-10',
    periode: '2026-09',
    nilai: 150000000,
  },
];

export const answerUnpaidInvoices = (): ScriptPart[] => [
  tool('t-inv', 'list_invoices', 'Invoice berstatus Submit'),
  text(
    'Ada **3 invoice** yang masih Submit, total **Rp 540.000.000**. Masing-masing dari proyek yang berbeda, ' +
      'semuanya untuk periode September 2026 dan terbit 7–10 Oktober 2026:',
  ),
  table({
    id: 'tbl-unpaid',
    title: 'Invoice belum dibayar per proyek',
    columns: UNPAID_COLUMNS,
    rows: UNPAID_ROWS,
    total_row: { no_invoice: 'Total', nama: null, proyek: null, no_sp2k: null, tgl_tagihan: null, periode: null, nilai: 540000000 },
    row_count: 3,
  }),
  text('Yang paling lama menunggu adalah DEMO-SMU3-03 (terbit 7 Oktober). Perlu saya tampilkan juga invoice yang sudah Kliring di Oktober sebagai pembanding?'),
];

export const answerOperationalComparison = (): ScriptPart[] => [
  tool('t-ops', 'list_cost_operations', 'Beban operasional 2025–2026'),
  text(
    'Total beban operasional **2025: Rp 327.408.000** dari 63 transaksi. ' +
      '**2026** sampai awal November: **Rp 277.102.000**. Sewa kantor tetap pos terbesar, 55% dari total 2025.',
  ),
  table({
    id: 'tbl-ops',
    title: 'Beban operasional per jenis, 2025 dan 2026',
    columns: [
      { key: 'jenis', label: 'Jenis beban', type: 'text' },
      { key: 'y2025', label: '2025', type: 'currency' },
      { key: 'y2026', label: '2026 (s/d Nov)', type: 'currency' },
      { key: 'porsi', label: 'Porsi 2025', type: 'percent' },
    ],
    rows: [
      { jenis: 'Sewa Kantor', y2025: 180000000, y2026: 154500000, porsi: 55.0 },
      { jenis: 'Konsumsi', y2025: 53910000, y2026: 45000000, porsi: 16.5 },
      { jenis: 'Listrik & Air', y2025: 38336000, y2026: 32000000, porsi: 11.7 },
      { jenis: 'Transportasi', y2025: 33544000, y2026: 28000000, porsi: 10.2 },
      { jenis: 'ATK', y2025: 17970000, y2026: 15000000, porsi: 5.5 },
      { jenis: 'Lainnya', y2025: 3648000, y2026: 2602000, porsi: 1.1 },
    ],
    total_row: { jenis: 'Total', y2025: 327408000, y2026: 277102000, porsi: 100 },
    row_count: 6,
  }),
  text('Karena 2026 belum genap setahun, perbandingan yang adil adalah per bulan: rata-rata 2025 sebesar Rp 27.284.000 per bulan. Mau saya hitung rata-rata 2026 per jenis beban?'),
];

export const answerDecemberReceipts = (): ScriptPart[] => [
  tool('t-inv', 'list_invoices', 'Invoice dibayar · Des 2025'),
  text(
    'Penerimaan **Desember 2025** hanya dari **1 invoice**: DEMO-RIA1-10, *Tagihan Pengadaan TAD Riau periode Oktober 2025*.\n\n' +
      '- Nilai tagihan dan penerimaan **Rp 160.000.000**, tanpa potongan.\n' +
      '- Ditagih 10 November 2025, dibayar 24 Desember 2025.',
  ),
];

export const answerBudgetAdmin = (): ScriptPart[] => [
  tool('t-sum', 'get_projects_summary', 'Ringkasan proyek'),
  text(
    'Group **Jasa EOS Sumut** punya 3 periode kontrak dengan sisa anggaran **Rp 1.041.420.000** dan manajemen fee **Rp 251.550.000**. ' +
      'Periode Jul–Des 2026 baru terserap 55,5% karena kontraknya masih berjalan.',
  ),
  table({
    id: 'tbl-eos',
    title: 'Sisa anggaran Jasa EOS Sumut',
    columns: [
      { key: 'proyek', label: 'Proyek', type: 'text', sub_key: 'no_sp2k' },
      { key: 'nilai', label: 'Nilai pekerjaan', type: 'currency' },
      { key: 'realisasi', label: 'Realisasi', type: 'currency' },
      { key: 'sisa', label: 'Sisa anggaran', type: 'currency' },
      { key: 'serapan', label: 'Serapan', type: 'percent' },
      { key: 'fee', label: 'Manajemen fee', type: 'currency' },
    ],
    rows: [
      { proyek: 'Jasa EOS Sumut Jan-Des 2025', no_sp2k: 'SP2K/DEMO/2025/001', nilai: 2160000000, realisasi: 1806570000, sisa: 353430000, serapan: 83.6, fee: 140400000 },
      { proyek: 'Jasa EOS Sumut Jan-Jun 2026', no_sp2k: 'SP2K/DEMO/2026/004', nilai: 1140000000, realisasi: 958930000, sisa: 181070000, serapan: 84.1, fee: 74100000 },
      { proyek: 'Jasa EOS Sumut Jul-Des 2026', no_sp2k: 'SP2K/DEMO/2026/005', nilai: 1140000000, realisasi: 633080000, sisa: 506920000, serapan: 55.5, fee: 37050000 },
    ],
    total_row: { proyek: 'Total', no_sp2k: null, nilai: 4440000000, realisasi: 3398580000, sisa: 1041420000, serapan: 76.5, fee: 251550000 },
    row_count: 3,
  }),
];

export const answerBudgetForbidden = (): ScriptPart[] => [
  tool('t-sum', 'get_projects_summary', 'Laporan margin · khusus admin', 'forbidden'),
  text(
    'Laporan margin dan sisa anggaran hanya bisa dibuka oleh admin, jadi tidak bisa saya tampilkan untuk akun Anda.\n\n' +
      'Yang bisa saya bantu: total tagihan, penerimaan dan pengeluaran per proyek. Mau saya tampilkan itu?',
  ),
];

export const answerDemoHelp = (): ScriptPart[] => [
  text(
    'Saat ini saya berjalan dengan **data contoh** (mode mock), jadi belum membaca data Gatra Budget yang sebenarnya. Coba salah satu ini:\n\n' +
      '- Berapa total tagihan dan pengeluaran bulan Januari 2026?\n' +
      '- Invoice mana saja yang masih Submit?\n' +
      '- Bandingkan beban operasional 2025 dan 2026 per jenis beban.\n' +
      '- Sisa anggaran proyek EOS Sumut (khusus admin).\n' +
      '- Lampirkan file Excel untuk diubah ke template import.',
  ),
];

/** Text streamed before the connection "drops" in the error scenario. */
export const answerBeforeError = (): ScriptPart[] => [
  tool('t-rep', 'get_monthly_report', 'Laporan bulanan 2026'),
  text('Saya ambil laporan bulanan 2026 dulu. Dari data Januari sampai Oktober, '),
];

// --- Excel conversion -------------------------------------------------------

/** One row of the converted file, keyed by template column (row = row number in the Data sheet). */
export type TemplateRow = { row: number } & Record<string, string | number>;

const PROJECTS: Record<string, string> = {
  'SP2K/DEMO/2026/001': 'Pengadaan TAD Sumbar',
  'SP2K/DEMO/2026/002': 'Pengadaan TAD Sumbar (SPR)',
  'SP2K/DEMO/2026/003': 'Pengadaan TAD Sumbar',
  'SP2K/DEMO/2026/004': 'Jasa EOS Sumut',
  'SP2K/DEMO/2026/006': 'Pengadaan TAD Batam',
};

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

const monthName = (period: string): string => {
  const [year, month] = period.split('-');
  return `${MONTHS[Number(month) - 1] ?? month} ${year}`;
};

type IconRow = [no: string, sp2k: string, tglTagihan: string, periode: string, status: 'Kliring' | 'Submit', tglBayar: string, nilai: number, metode?: 'SPR'];

const ICON_ROWS: IconRow[] = [
  ['014', 'SP2K/DEMO/2026/004', '2026-02-07', '2026-01', 'Kliring', '2026-02-20', 190000000],
  ['015', 'SP2K/DEMO/2026/001', '2026-02-08', '2026-01', 'Kliring', '2026-02-24', 200000000],
  ['021', 'SP2K/DEMO/2026/004', '2026-03-06', '2026-02', 'Kliring', '2026-03-19', 190000000],
  ['022', 'SP2K/DEMO/2026/001', '2026-03-09', '2026-02', 'Submit', '', 200000000],
  ['027', 'SP2K/DEMO/2026/002', '2026-03-02', '2026-03, 2026-04', 'Submit', '', 410000000, 'SPR'],
  ['031', 'SP2K/DEMO/2026/004', '2026-04-07', '2026-03', 'Kliring', '2026-04-21', 190000000],
  ['032', 'SP2K/DEMO/2026/006', '2026-04-09', '2026-03', 'Kliring', '2026-04-27', 150000000],
  ['033', 'SP2K-ICN-07', '2026-05-08', '2026-04', 'Submit', '', 150000000],
  ['034', 'SP2K/DEMO/2026/004', '2026-05-07', '2026-04', 'Kliring', '2026-05-20', 190000000],
  ['035', 'SP2K/DEMO/2026/003', '2026-06-08', '2026-05', 'Kliring', '2026-06-22', 200000000],
  ['036', 'SP2K/DEMO/2026/004', '2026-06-05', '2026-05', 'Kliring', '', 190000000],
  ['037', 'SP2K/DEMO/2026/006', '2026-06-09', '2026-05', 'Submit', '', 150000000],
  ['038', 'SP2K/DEMO/2026/003', '2026-07-08', '2026-06', 'Submit', '', 200000000],
  ['039', 'SP2K/DEMO/2026/004', '2026-07-07', '2026-06', 'Submit', '', 190000000],
];

/** No Invoice that already exist in the system: the dry run reports them as updates. */
export const EXISTING_INVOICES = new Set(['INV/ICON/2026/014', 'INV/ICON/2026/015']);

export const iconTemplateRows = (): TemplateRow[] =>
  ICON_ROWS.map(([no, sp2k, tglTagihan, periode, status, tglBayar, nilai, metode], index) => {
    const firstPeriod = periode.split(',')[0]?.trim() ?? periode;
    const project = PROJECTS[sp2k] ?? 'Pengadaan TAD Batam';
    return {
      row: index + 2,
      no_sp2k: sp2k,
      no_invoice: `INV/ICON/2026/${no}`,
      nama_invoice: `Tagihan ${project} periode ${monthName(firstPeriod)}${metode === 'SPR' ? ' s/d April 2026' : ''}`,
      tgl_tagihan: tglTagihan,
      status,
      metode_pembayaran: metode ?? 'Kontrak',
      periode_tagihan: periode,
      tgl_bayar: tglBayar,
      nilai,
      nilai_penerimaan: '',
      jenis_potongan: '',
      manajemen_fee: '',
      description: '',
    };
  });

const INVOICE_PREVIEW_COLUMNS: AiTableColumn[] = [
  { key: 'no_invoice', label: 'No Invoice', type: 'text' },
  { key: 'no_sp2k', label: 'No SP2K', type: 'text' },
  { key: 'tgl_tagihan', label: 'Tgl Tagihan', type: 'date' },
  { key: 'periode_tagihan', label: 'Periode', type: 'month' },
  { key: 'status', label: 'Status', type: 'text' },
  { key: 'nilai', label: 'Nilai (Rp)', type: 'currency' },
];

export const PREVIEW_ROWS = 5;

/** The issues of the ICON file before any fix; `validateRows` drops the ones already fixed. */
const ICON_ISSUES: AiImportJob['issues'] = [
  {
    row: 9,
    field: 'no_sp2k',
    message: 'No SP2K “SP2K-ICN-07” tidak ditemukan. Yang paling mirip: SP2K/DEMO/2026/006 (Pengadaan TAD Batam Mar-Des 2026).',
    fix: { label: 'Pakai SP2K/DEMO/2026/006', patches: [{ row: 9, field: 'no_sp2k', value: 'SP2K/DEMO/2026/006' }] },
  },
  {
    row: 12,
    field: 'tgl_bayar',
    message: 'Status di file “Lunas” (Kliring), tetapi Tgl Lunas kosong. Kliring wajib punya Tanggal Bayar.',
    fix: { label: 'Jadikan Submit', patches: [{ row: 12, field: 'status', value: 'Submit' }] },
  },
];

const KNOWN_SP2K = new Set(Object.keys(PROJECTS));

/** Re-checks rows the way the backend dry run would for this demo file. */
export const validateRows = (
  rows: TemplateRow[],
): Pick<AiImportJob, 'issues' | 'issue_count' | 'issue_rows' | 'dry_run' | 'total_amount' | 'preview_rows'> => {
  const issues = ICON_ISSUES.filter((issue) => {
    const row = rows.find((r) => r.row === issue.row);
    if (!row) return false;
    if (issue.field === 'no_sp2k') return !KNOWN_SP2K.has(String(row.no_sp2k));
    if (issue.field === 'tgl_bayar') return row.status === 'Kliring' && row.tgl_bayar === '';
    return true;
  });
  const blocked = new Set(issues.map((issue) => issue.row));
  const valid = rows.filter((row) => !blocked.has(row.row));
  const updatedKeys = valid.map((row) => String(row.no_invoice)).filter((key) => EXISTING_INVOICES.has(key));
  return {
    issues,
    issue_count: issues.length,
    issue_rows: blocked.size,
    dry_run: { created: valid.length - updatedKeys.length, updated: updatedKeys.length, updated_keys: updatedKeys },
    total_amount: rows.reduce((sum, row) => sum + Number(row.nilai || 0), 0),
    preview_rows: rows.slice(0, PREVIEW_ROWS).map((row) => ({
      row: row.row,
      ...Object.fromEntries(INVOICE_PREVIEW_COLUMNS.map((col) => [col.key, row[col.key] ?? null])),
    })),
  };
};

export const ICON_MAPPING: AiImportJob['mapping'] = [
  { source: 'No. Tagihan', target: 'no_invoice', note: null },
  { source: 'Proyek', target: 'no_sp2k', note: 'dicocokkan ke data proyek' },
  { source: 'Uraian', target: 'nama_invoice', note: null },
  { source: 'Tgl Terbit', target: 'tgl_tagihan', note: '“07 Feb 2026” → 2026-02-07' },
  { source: 'Untuk Bulan', target: 'periode_tagihan', note: '“Januari 2026” → 2026-01' },
  { source: 'Jumlah (Rp)', target: 'nilai', note: '“Rp 190.000.000” → 190000000' },
  { source: 'Status Bayar', target: 'status', note: 'Lunas → Kliring, Belum → Submit' },
  { source: 'Tgl Lunas', target: 'tgl_bayar', note: null },
  { source: null, target: 'metode_pembayaran', note: 'Kontrak; SPR bila lebih dari 1 bulan' },
];

export const INVOICE_PREVIEW = INVOICE_PREVIEW_COLUMNS;

export const conversionIntro = (sheet: string, rows: number): ScriptPart[] => [
  tool('t-file', 'inspect_file', 'Membaca file Excel'),
  tool('t-map', 'apply_mapping', 'Memetakan ke Template Invoice'),
  tool('t-dry', 'validate_import', 'Cek ke sistem (dry run)'),
  text(`Saya baca sheet “${sheet}” (judul di baris 1–3, header di baris 4, ${rows} baris data) dan memetakannya ke Template Invoice:`),
];

export const conversionOutro = (issueRows: number[]): ScriptPart[] =>
  issueRows.length === 0
    ? [text('Semua baris lolos cek ke sistem. Unduh file-nya untuk diperiksa, atau langsung upload ke sistem.')]
    : [
        text(
          `Baris ${issueRows.join(' dan ')} perlu diperbaiki dulu. Pilih perbaikan yang saya sarankan, ` +
            'atau balas dengan koreksi Anda, misalnya “baris 9 pakai SP2K/DEMO/2026/006”.',
        ),
      ];

export const patchIntro = (count: number): ScriptPart[] => [
  tool('t-patch', 'patch_rows', `Memperbaiki ${count} baris`),
  tool('t-dry2', 'validate_import', 'Cek ulang ke sistem (dry run)'),
];

// --- Template Mapping ----------------------------------------------------------

/** Demo files whose name contains "beda" have one column the template does not know. */
export const TEMPLATE_DIFFERENCES = ['kolom “Keterangan” baru di file ini, tidak dipakai'];

export const templateIntro = (template: string): ScriptPart[] => [
  tool('t-file', 'inspect_file', 'Membaca file Excel'),
  tool('t-map', 'apply_mapping', `Memakai template ${template}`),
  tool('t-dry', 'validate_import', 'Cek ke sistem (dry run)'),
];

export const templateText = (template: string, sheet: string, differences: string[]): ScriptPart =>
  text(
    differences.length === 0
      ? `Saya memetakan sheet “${sheet}” dengan template **${template}**. Semua kolomnya cocok, jadi tidak ada kolom yang ditebak ulang.`
      : `Saya memetakan sheet “${sheet}” dengan template **${template}**. Ada yang berbeda dari template: ${differences.join('; ')}. ` +
          'Kolom lainnya dipetakan persis seperti template.',
  );

export const templateOffer = (template: string): ScriptPart[] => [
  tool('t-file', 'inspect_file', 'Membaca file Excel'),
  text(
    `Format file ini sudah pernah diupload sebelumnya dan cocok dengan template **${template}**. ` +
      'Apakah Anda ingin saya memetakannya dengan template itu? Balas “ya” untuk memakai template, ' +
      'atau “tidak” bila file ini perlu dipetakan dari awal.',
  ),
];

export const templateNeedsFile = (template: string): ScriptPart[] => [
  text(`Template **${template}** siap dipakai. Lampirkan file Excel-nya, lalu saya petakan dengan template itu.`),
];

export const templateWrongKind = (template: string, kindLabel: string): ScriptPart[] => [
  text(
    `Template **${template}** untuk ${kindLabel}, sedangkan mode demo hanya punya contoh rekap tagihan. ` +
      'Coba dengan template untuk Template Invoice.',
  ),
];

export const SEED_TRANSACTION_FIELDS: AiImportJob['mapping'] = [
  { source: 'Kode Proyek', target: 'no_sp2k', note: 'dicocokkan ke data proyek' },
  { source: 'Kategori', target: 'cost_type', note: 'dicocokkan ke Jenis Biaya' },
  { source: 'Tanggal', target: 'tanggal_transaksi', note: '“15/03/2026” → 2026-03-15' },
  { source: 'Nominal', target: 'jumlah_realisasi', note: '“2.500.000” → 2500000' },
  { source: 'Uraian', target: 'deskripsi_realisasi', note: null },
  { source: 'Jml TK', target: 'jumlah_tenaga_kerja', note: null },
];
