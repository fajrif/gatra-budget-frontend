import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Loader2, Save } from 'lucide-react';
import { aiApi } from '@/api/ai';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/use-toast';
import type { AiImportMapping } from '@/types';
import { getErrorMessage } from '@/utils/getErrorMessage';
import { TEMPLATE_NAME_MAX, templateNameProblem } from '@/utils/importMappings';

interface RenameImportMappingDialogProps {
  /** The template to rename; null closes the dialog. */
  mapping: AiImportMapping | null;
  /** Every template, for the unique-name check. */
  mappings: AiImportMapping[];
  onClose: () => void;
  onFinish: (shouldRefresh: boolean) => void;
}

const RenameForm = ({ mapping, mappings, onClose, onFinish }: RenameImportMappingDialogProps & { mapping: AiImportMapping }) => {
  const { toast } = useToast();
  const [name, setName] = useState(mapping.name);
  const [touched, setTouched] = useState(false);
  const problem = templateNameProblem(name, mappings, mapping.id);

  const renameMutation = useMutation({
    mutationFn: (next: string) => aiApi.renameImportMapping(mapping.id, next),
    onSuccess: (saved) => {
      toast({ title: 'Nama template diubah', description: `Sekarang dipanggil @${saved.name} di chat.`, variant: 'success' });
      onFinish(true);
    },
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (problem) return;
    if (name.trim() === mapping.name) {
      onFinish(false);
      return;
    }
    renameMutation.mutate(name.trim());
  };

  const error = renameMutation.isError
    ? getErrorMessage(renameMutation.error, 'Nama template belum diubah.')
    : touched
      ? problem
      : null;

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <Label htmlFor="template-rename">Nama template</Label>
        <Input
          id="template-rename"
          autoFocus
          value={name}
          maxLength={TEMPLATE_NAME_MAX}
          onChange={(event) => {
            setName(event.target.value);
            renameMutation.reset();
          }}
          onBlur={() => setTouched(true)}
          className="mt-1"
        />
        {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
        <p className="mt-2 text-xs text-slate-500">
          Pesan lama yang menyebut nama sebelumnya tidak berubah. Isi pemetaannya tetap sama.
        </p>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={renameMutation.isPending}>
          Batal
        </Button>
        <Button type="submit" disabled={renameMutation.isPending} className="bg-green-600 hover:bg-green-700">
          {renameMutation.isPending ? (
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
  );
};

const RenameImportMappingDialog = ({ mapping, ...props }: RenameImportMappingDialogProps) => {
  if (!mapping) return null;
  return (
    <Dialog open onOpenChange={props.onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Ubah nama template</DialogTitle>
        </DialogHeader>
        {/* Keyed so the form starts from the chosen template's name every time. */}
        <RenameForm key={mapping.id} mapping={mapping} {...props} />
      </DialogContent>
    </Dialog>
  );
};

export default RenameImportMappingDialog;
