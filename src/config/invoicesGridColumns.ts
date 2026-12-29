import type { ColDef } from 'ag-grid-community';
import { ActionMenuCellRenderer, BadgeCellRenderer, CurrencyCellRenderer } from '@/components/ag-grid/cellRenderers';
import { formatRupiah } from '@/utils/formatters';
import { formatPeriod, formatPeriods } from '@/utils/billingPeriods';
import type { GridActionHandlers } from '@/config/gridTypes';
import type { Invoice } from '@/types';
import { shownAs } from '@/config/defaultColDef';
import { amountColumn, dateColumn } from '@/config/columnFilters';

export { defaultColDef } from '@/config/defaultColDef';

export const invoiceStatusBadgeClasses: Record<string, { bg: string; text: string; border: string }> = {
  Submit: { bg: 'bg-amber-100', text: 'text-amber-800', border: 'border-amber-200' },
  Kliring: { bg: 'bg-green-100', text: 'text-green-800', border: 'border-green-200' },
};

export const paymentMethodBadgeClasses: Record<string, { bg: string; text: string; border: string }> = {
  Kontrak: { bg: 'bg-blue-100', text: 'text-blue-800', border: 'border-blue-200' },
  SPR: { bg: 'bg-purple-100', text: 'text-purple-800', border: 'border-purple-200' },
};

/** Nilai Tagihan minus Nilai Penerimaan and PPN for a cleared invoice; null while Submit. */
const potonganOf = (row: Invoice | undefined) =>
  row && row.status === 'Kliring' ? Number(row.nilai) - Number(row.nilai_penerimaan ?? row.nilai) - Number(row.nilai_ppn ?? 0) : null;

export const createInvoicesColumnDefs = ({
  onEdit,
  onDelete,
  onKliring,
  onCancelKliring,
}: GridActionHandlers<Invoice> & {
  onKliring: (row: Invoice) => void;
  onCancelKliring: (row: Invoice) => void;
}): ColDef<Invoice>[] => [
  {
    field: 'no_invoice',
    headerName: 'No. Invoice',
    width: 150,
  },
  {
    field: 'nama_invoice',
    headerName: 'Nama Invoice',
  },
  {
    field: 'project.judul_pekerjaan',
    headerName: 'Proyek',
  },
  {
    field: 'periode_tagihan',
    headerName: 'Periode Tagihan',
    width: 170,
    // Also searchable month by month: "Mar 2026" finds "Mar, Apr 2026".
    ...shownAs(formatPeriods, (periods: string[] | null) =>
      [formatPeriods(periods), ...(periods ?? []).map(formatPeriod)].join(' | ')
    ),
  },
  {
    field: 'metode_pembayaran',
    headerName: 'Metode',
    width: 110,
    cellRendererSelector: (params) => ({
      component: BadgeCellRenderer,
      params: { badgeClasses: paymentMethodBadgeClasses[params.data?.metode_pembayaran ?? ''] },
    }),
  },
  {
    field: 'tgl_tagihan',
    headerName: 'Tgl Tagihan',
    width: 130,
    ...dateColumn(),
  },
  {
    field: 'tgl_bayar',
    headerName: 'Tgl Bayar',
    width: 130,
    ...dateColumn(),
  },
  {
    field: 'nilai',
    ...amountColumn(),
    headerName: 'Nilai Tagihan',
    cellRenderer: CurrencyCellRenderer,
  },
  {
    field: 'nilai_penerimaan',
    ...amountColumn(),
    headerName: 'Nilai Penerimaan',
    valueFormatter: (p) => (p.value == null ? '-' : formatRupiah(p.value)),
  },
  {
    headerName: 'PPN',
    ...amountColumn(),
    valueGetter: (p) => (p.data?.status === 'Kliring' ? Number(p.data.nilai_ppn ?? 0) : null),
    valueFormatter: (p) => (p.value == null ? '-' : formatRupiah(p.value)),
  },
  {
    headerName: 'Potongan',
    ...amountColumn(),
    valueGetter: (p) => potonganOf(p.data),
    valueFormatter: (p) => (p.value == null ? '-' : formatRupiah(p.value)),
  },
  {
    field: 'manajemen_fee',
    ...amountColumn(),
    headerName: 'Manajemen Fee',
    cellRenderer: CurrencyCellRenderer,
  },
  {
    field: 'status',
    headerName: 'Status',
    width: 110,
    cellRendererSelector: (params) => ({
      component: BadgeCellRenderer,
      params: { badgeClasses: invoiceStatusBadgeClasses[params.data?.status ?? ''] },
    }),
  },
  {
    headerName: 'Aksi',
    width: 60,
    resizable: false,
    sortable: false,
    filter: false,
    floatingFilter: false,
    cellRenderer: ActionMenuCellRenderer,
    cellRendererParams: {
      onEdit,
      onDelete,
      // Clearing actions depend on the invoice's status: Kliring, or Ubah/Batalkan once cleared.
      extraActions: (row: Invoice) =>
        row.status === 'Kliring'
          ? [
              { label: 'Ubah Kliring', onClick: onKliring },
              { label: 'Batalkan Kliring', onClick: onCancelKliring, danger: true },
            ]
          : [{ label: 'Kliring', onClick: onKliring }],
    },
  },
];
