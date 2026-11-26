import type { ColDef } from 'ag-grid-community';
import { ActionMenuCellRenderer } from '@/components/ag-grid/cellRenderers';
import type { GridActionHandlers } from '@/config/gridTypes';
import type { DeductionType } from '@/types';

export { defaultColDef } from '@/config/defaultColDef';

export const createDeductionTypesColumnDefs = ({
  onEdit,
  onDelete,
}: GridActionHandlers<DeductionType>): ColDef<DeductionType>[] => [
  {
    field: 'nama',
    headerName: 'Nama Potongan',
  },
  {
    field: 'deskripsi',
    headerName: 'Deskripsi',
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
