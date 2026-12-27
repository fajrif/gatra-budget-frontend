import type { ColDef } from 'ag-grid-community';
import { ActionMenuCellRenderer } from '@/components/ag-grid/cellRenderers';
import type { AiImportMapping } from '@/types';
import { formatRelativeDay, IMPORT_KIND_META } from '@/utils/aiAssistant';

export { defaultColDef } from '@/config/defaultColDef';

interface ImportMappingHandlers {
  onView: (row: AiImportMapping) => void;
  onRename: (row: AiImportMapping) => void;
  onDelete: (row: AiImportMapping) => void;
}

const noFilter = { filter: false, floatingFilter: false } as const;

export const createImportMappingsColumnDefs = ({
  onView,
  onRename,
  onDelete,
}: ImportMappingHandlers): ColDef<AiImportMapping>[] => [
  {
    field: 'name',
    headerName: 'Nama Template',
    flex: 2,
    cellClass: 'cursor-pointer font-medium text-blue-800 hover:underline',
    onCellClicked: (p) => {
      if (p.data) onView(p.data);
    },
  },
  {
    colId: 'kind',
    headerName: 'Template Tujuan',
    valueGetter: (p) => (p.data ? IMPORT_KIND_META[p.data.kind].module : ''),
  },
  {
    colId: 'columns',
    headerName: 'Kolom',
    valueGetter: (p) => p.data?.headers.length ?? 0,
    ...noFilter,
  },
  {
    field: 'created_by',
    headerName: 'Dibuat Oleh',
  },
  {
    field: 'last_used_at',
    headerName: 'Terakhir Dipakai',
    valueFormatter: (p) => (p.value ? formatRelativeDay(p.value) : 'Belum pernah'),
    ...noFilter,
  },
  {
    field: 'use_count',
    headerName: 'Dipakai',
    valueFormatter: (p) => `${p.value ?? 0} kali`,
    ...noFilter,
  },
  {
    headerName: 'Aksi',
    width: 60,
    resizable: false,
    sortable: false,
    ...noFilter,
    cellRenderer: ActionMenuCellRenderer,
    cellRendererParams: {
      onView,
      onEdit: onRename,
      onDelete,
      editLabel: 'Ubah nama',
      canManage: (row: AiImportMapping) => row.can_manage,
    },
  },
];
