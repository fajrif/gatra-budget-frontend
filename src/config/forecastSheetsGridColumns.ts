import type { ColDef } from 'ag-grid-community';
import { ActionMenuCellRenderer, CurrencyCellRenderer } from '@/components/ag-grid/cellRenderers';
import type { GridActionHandlers } from '@/config/gridTypes';
import { bulanLabel } from '@/utils/forecast';
import { formatRupiah } from '@/utils/formatters';
import type { ForecastSheetListItem } from '@/types';
import { shownAs } from '@/config/defaultColDef';
import { amountColumn, dateColumn } from '@/config/columnFilters';

export { defaultColDef } from '@/config/defaultColDef';

const selisihOf = (row?: ForecastSheetListItem) => (row ? row.total_pemasukan - row.total_pengeluaran : 0);

export const createForecastSheetsColumnDefs = ({
  onEdit,
  onDelete,
  onView,
}: GridActionHandlers<ForecastSheetListItem>): ColDef<ForecastSheetListItem>[] => [
  {
    field: 'nama',
    headerName: 'Nama Sheet',
    minWidth: 220,
    cellStyle: { fontWeight: 600, cursor: 'pointer' },
  },
  {
    field: 'bulan',
    headerName: 'Periode',
    ...shownAs(bulanLabel),
  },
  { ...amountColumn(), field: 'saldo', headerName: 'Saldo', cellRenderer: CurrencyCellRenderer },
  { ...amountColumn(), field: 'total_pengeluaran', headerName: 'Total Pengeluaran', cellRenderer: CurrencyCellRenderer },
  {
    field: 'total_pemasukan',
    ...amountColumn(),
    headerName: 'Total Pemasukan',
    cellRenderer: CurrencyCellRenderer,
  },
  {
    field: 'jumlah_invoice',
    headerName: 'Tagihan Dicentang',
    width: 140,
    type: 'rightAligned',
  },
  {
    headerName: 'Selisih (+/−)',
    ...amountColumn(),
    valueGetter: (p) => selisihOf(p.data),
    valueFormatter: (p) => `${p.value > 0 ? '+' : ''}${formatRupiah(p.value)}`,
    cellClass: (p) => (p.value >= 0 ? 'text-green-700 font-semibold' : 'text-red-600 font-semibold'),
  },
  {
    field: 'updated_at',
    headerName: 'Terakhir Diubah',
    ...dateColumn(),
  },
  {
    headerName: 'Aksi',
    width: 60,
    resizable: false,
    sortable: false,
    filter: false,
    floatingFilter: false,
    cellRenderer: ActionMenuCellRenderer,
    cellRendererParams: { onView, onEdit, onDelete },
  },
];
