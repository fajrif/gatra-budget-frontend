import { useState, type FormEvent } from 'react';
import { Loader2, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/use-toast';
import { useImportMappings } from '@/hooks/useImportMappings';
import type { AiImportJob, AiImportMapping } from '@/types';
import { IMPORT_KIND_META } from '@/utils/aiAssistant';
import { getErrorMessage } from '@/utils/getErrorMessage';
import { TEMPLATE_NAME_MAX, templateNameProblem } from '@/utils/importMappings';
import { FactList, MappingList } from './importParts';

interface SaveTemplateDialogProps {
  job: AiImportJob;
  open: boolean;
  onClose: () => void;
  onSave: (name: string) => Promise<AiImportMapping>;
}

/** Names a clean mapping and saves it as a Template Mapping (from the chat card). */
export const SaveTemplateDialog = ({ job, open, onClose, onSave }: SaveTemplateDialogProps) => {
  const { toast } = useToast();
  const { data: mappings = [] } = useImportMappings();
  const [name, setName] = useState('');
  const [touched, setTouched] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const problem = templateNameProblem(name, mappings);
  const error = serverError ?? (touched ? problem : null);
  const columns = job.mapping.filter((field) => field.source).length;

  const close = () => {
    if (saving) return;
    setName('');
    setTouched(false);
    setServerError(null);
    onClose();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (problem) return;
    setSaving(true);
    try {
      const saved = await onSave(name.trim());
      toast({
        title: 'Template disimpan',
        description: `Ketik @ di chat lalu pilih “${saved.name}” untuk memakainya.`,
        variant: 'success',
      });
      setSaving(false);
      close();
    } catch (err) {
      setServerError(getErrorMessage(err, 'Template belum tersimpan.'));
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Simpan sebagai template</DialogTitle>
          <DialogDescription>
            File berikutnya dengan format yang sama bisa dipetakan tanpa ditebak ulang: ketik @ di chat lalu pilih
            template ini. Yang disimpan hanya nama kolom dan aturan pemetaannya, bukan isi file.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
          <div>
            <Label htmlFor="template-name">Nama template</Label>
            <Input
              id="template-name"
              autoFocus
              value={name}
              maxLength={TEMPLATE_NAME_MAX}
              placeholder="Rekap Tagihan Invoice - Ver.1"
              onChange={(event) => {
                setName(event.target.value);
                setServerError(null);
              }}
              onBlur={() => setTouched(true)}
              className="mt-1"
            />
            {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
          </div>

          <div className="rounded-xl border border-slate-200">
            <FactList
              items={[
                { label: 'Template tujuan', value: IMPORT_KIND_META[job.kind].template },
                { label: 'Diambil dari', value: `${job.source_filename} · sheet ${job.sheet}` },
                { label: 'Kolom sumber', value: `${columns} kolom` },
              ]}
            />
          </div>

          <div>
            <p className="mb-2 text-sm font-medium text-slate-700">Pemetaan kolom</p>
            <MappingList fields={job.mapping} />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={close} disabled={saving}>
              Batal
            </Button>
            <Button type="submit" disabled={saving} className="bg-green-600 hover:bg-green-700">
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <Save className="mr-2 h-4 w-4" />
                  Simpan
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
