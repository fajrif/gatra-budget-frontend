import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FactList, MappingList } from '@/components/ai/importParts';
import type { AiImportMapping } from '@/types';
import { formatDateTime, formatRelativeDay, IMPORT_KIND_META } from '@/utils/aiAssistant';
import { mentionToken } from '@/utils/importMappings';

interface ImportMappingDetailDialogProps {
  mapping: AiImportMapping | null;
  onClose: () => void;
}

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** Read-only view of a Template Mapping: where it came from and how each column is mapped. */
const ImportMappingDetailDialog = ({ mapping, onClose }: ImportMappingDetailDialogProps) => {
  if (!mapping) return null;
  const used =
    mapping.use_count === 0 || !mapping.last_used_at
      ? 'Belum pernah'
      : `${mapping.use_count} kali, terakhir ${lowerFirst(formatRelativeDay(mapping.last_used_at))}`;

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="pr-6">{mapping.name}</DialogTitle>
          <DialogDescription>{IMPORT_KIND_META[mapping.kind].template}</DialogDescription>
        </DialogHeader>

        <div className="rounded-xl border border-slate-200">
          <FactList
            items={[
              { label: 'Diambil dari', value: mapping.source_filename },
              { label: 'Sheet', value: `${mapping.sheet} · header di baris ${mapping.header_row}` },
              { label: 'Dibuat', value: `${mapping.created_by}, ${formatDateTime(mapping.created_at)}` },
              { label: 'Dipakai', value: used },
            ]}
          />
        </div>

        <div>
          <p className="mb-2 text-sm font-medium text-slate-700">Pemetaan kolom</p>
          <MappingList fields={mapping.fields} />
        </div>

        <p className="rounded-lg bg-slate-50 px-3 py-2.5 text-sm text-slate-600">
          Pakai di AI Assistant: ketik @ lalu pilih template ini, atau tulis{' '}
          <code className="rounded bg-white px-1 py-0.5 font-mono text-xs text-slate-800">{mentionToken(mapping.name)}</code> di
          pesan bersama file Excel-nya.
        </p>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Tutup
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ImportMappingDetailDialog;
