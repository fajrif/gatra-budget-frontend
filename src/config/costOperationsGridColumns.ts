import type { ColDef } from 'ag-grid-community';
import { ActionMenuCellRenderer, CurrencyCellRenderer } from '@/components/ag-grid/cellRenderers';
import type { GridActionHandlers } from '@/config/gridTypes';
import type { CostOperation } from '@/types';
import { amountColumn, dateColumn } from '@/config/columnFilters';

export { defaultColDef } from '@/config/defaultColDef';

export const createCostOperationsColumnDefs = ({
  onEdit,
  onDelete,
}: GridActionHandlers<CostOperation>): ColDef<CostOperation>[] => [
  {
    field: 'tanggal_transaksi',
    headerName: 'Tanggal',
    width: 120,
    ...dateColumn(),
  },
  {
    field: 'operational_cost_type.nama_biaya',
    headerName: 'Jenis Beban',
  },
  {
    field: 'deskripsi',
    headerName: 'Deskripsi',
  },
  {
    field: 'jumlah',
    ...amountColumn(),
    headerName: 'Jumlah',
    cellRenderer: CurrencyCellRenderer,
  },
  {
    headerName: 'Aksi',
    width: 60,
    resizable: false,
    sortable: false,
    filter: false,
    floatingFilter: false,
    cellRenderer: ActionMenuCellRenderer,
    cellRendererParams: { onEdit, onDelete },
  },
];
