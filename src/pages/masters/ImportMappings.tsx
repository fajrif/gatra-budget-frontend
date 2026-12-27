import { useCallback, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AgGridReact } from 'ag-grid-react';
import { FileCog, Upload } from 'lucide-react';
import { aiApi } from '@/api/ai';
import ImportMappingDetailDialog from '@/components/dialogs/masters/ImportMappingDetailDialog';
import RenameImportMappingDialog from '@/components/dialogs/masters/RenameImportMappingDialog';
import UploadImportMappingDialog from '@/components/dialogs/masters/UploadImportMappingDialog';
import AboutCard from '@/components/ui/AboutCard';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { useToast } from '@/components/ui/use-toast';
import { createImportMappingsColumnDefs, defaultColDef } from '@/config/importMappingsGridColumns';
import { IMPORT_MAPPINGS_KEY, useImportMappings } from '@/hooks/useImportMappings';
import { appTheme } from '@/lib/agGridTheme';
import type { AiImportMapping } from '@/types';
import { getErrorMessage } from '@/utils/getErrorMessage';

/**
 * Template Mapping: Excel formats the AI has mapped before, reused in the AI
 * Assistant by mentioning them with @. Any user may list, view and upload;
 * renaming and deleting are for the maker of a template or an admin.
 */
const ImportMappings = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data, isLoading, isError } = useImportMappings();
  const mappings = useMemo(() => data ?? [], [data]);
  const [uploading, setUploading] = useState(false);
  const [viewing, setViewing] = useState<AiImportMapping | null>(null);
  const [renaming, setRenaming] = useState<AiImportMapping | null>(null);

  const refresh = useCallback(
    () => queryClient.invalidateQueries({ queryKey: IMPORT_MAPPINGS_KEY }),
    [queryClient],
  );

  const deleteMutation = useMutation({
    mutationFn: (mapping: AiImportMapping) => aiApi.deleteImportMapping(mapping.id),
    onSuccess: (_, mapping) => {
      void refresh();
      toast({ title: 'Template dihapus', description: `“${mapping.name}” tidak bisa dipakai lagi di chat.`, variant: 'success' });
    },
    onError: (err) => {
      toast({ title: 'Template belum terhapus', description: getErrorMessage(err, 'Coba lagi sebentar lagi.'), variant: 'destructive' });
    },
  });
  const { mutate: deleteMapping } = deleteMutation;

  // ActionMenuCellRenderer confirms the delete before calling onDelete.
  const columnDefs = useMemo(
    () =>
      createImportMappingsColumnDefs({
        onView: setViewing,
        onRename: setRenaming,
        onDelete: (mapping) => deleteMapping(mapping),
      }),
    [deleteMapping],
  );

  const finish = (shouldRefresh: boolean) => {
    if (shouldRefresh) void refresh();
    setUploading(false);
    setRenaming(null);
  };

  return (
    <div className="p-4 md:p-8 bg-gradient-to-br from-slate-50 to-slate-100 min-h-screen">
      <div className="max-w-7xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Template Mapping</h1>
          <p className="text-slate-500 mt-1">Format Excel yang sudah pernah dipetakan AI, untuk dipakai ulang di AI Assistant</p>
        </div>
        <AboutCard icon={FileCog} title="Tentang Template Mapping">
          <p className="text-sm text-slate-700 mb-3">
            Template Mapping menyimpan cara kolom sebuah format Excel dipetakan ke template import (Proyek, Transaksi,
            Invoice atau Beban Operasional). Di AI Assistant, ketik @ lalu pilih template agar file dengan format yang sama
            dipetakan tanpa ditebak ulang. Tanpa @, AI hanya menawarkan template yang cocok dan menunggu jawaban Anda.
          </p>
          <p className="text-sm text-slate-700">
            Yang disimpan hanya nama kolom dan aturan pemetaannya, bukan isi file. Pemetaan tidak bisa diubah: bila
            formatnya berubah, upload contoh file baru dan simpan dengan nama baru, misalnya “Ver.2”.
          </p>
        </AboutCard>
        <Card className="border-none shadow-lg">
          <CardHeader className="border-b border-slate-100">
            <div className="flex justify-end items-center">
              <Button onClick={() => setUploading(true)} className="bg-blue-900 hover:bg-blue-800">
                <Upload className="w-4 h-4 mr-2" />
                Upload Template
              </Button>
            </div>
          </CardHeader>
          <CardContent className="pt-6">
            {isLoading ? (
              <div className="text-center py-8">Memuat...</div>
            ) : isError ? (
              <div className="text-center py-8 text-red-600">Daftar template belum bisa dimuat. Coba muat ulang halaman.</div>
            ) : mappings.length === 0 ? (
              <div className="text-center py-8 text-slate-500">
                Belum ada template. Upload contoh file, atau simpan dari kartu Hasil Mapping di AI Assistant.
              </div>
            ) : (
              <div className="ag-grid-wrapper" style={{ height: 500, width: '100%' }}>
                <AgGridReact
                  theme={appTheme}
                  rowData={mappings}
                  columnDefs={columnDefs}
                  defaultColDef={defaultColDef}
                  getRowId={(params) => params.data.id}
                  pagination
                  paginationPageSize={20}
                  paginationPageSizeSelector={[20, 50, 100]}
                  animateRows
                  suppressCellFocus
                  overlayNoRowsTemplate="<span>Tidak ada data.</span>"
                />
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <UploadImportMappingDialog
        isOpen={uploading}
        mappings={mappings}
        onClose={() => setUploading(false)}
        onFinish={finish}
      />
      <RenameImportMappingDialog
        mapping={renaming}
        mappings={mappings}
        onClose={() => setRenaming(null)}
        onFinish={finish}
      />
      <ImportMappingDetailDialog mapping={viewing} onClose={() => setViewing(null)} />
    </div>
  );
};

export default ImportMappings;
