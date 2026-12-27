import { useRef, useState, type FormEvent } from 'react';
import { CircleCheck, FileSpreadsheet, Loader2, Save, Sparkles, TriangleAlert } from 'lucide-react';
import { aiApi } from '@/api/ai';
import { FactList, MappingList, PreviewTable } from '@/components/ai/importParts';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import Select from '@/components/ui/select';
import { useToast } from '@/components/ui/use-toast';
import type { AiImportJob, AiImportMapping, ImportKind } from '@/types';
import { AI_ACCEPT_ATTRIBUTE, formatFileSize, IMPORT_KIND_META, validateAiFile } from '@/utils/aiAssistant';
import { getErrorMessage } from '@/utils/getErrorMessage';
import { TEMPLATE_NAME_MAX, templateNameProblem } from '@/utils/importMappings';

interface UploadImportMappingDialogProps {
  isOpen: boolean;
  /** Every template, for the unique-name check. */
  mappings: AiImportMapping[];
  onClose: () => void;
  onFinish: (shouldRefresh: boolean) => void;
}

type Step = 'form' | 'mapping' | 'result';

const KIND_OPTIONS = (Object.keys(IMPORT_KIND_META) as ImportKind[]).map((kind) => ({
  value: kind,
  label: IMPORT_KIND_META[kind].template,
}));

const isImportKind = (value: string): value is ImportKind => value in IMPORT_KIND_META;

/**
 * Upload on the Template Mapping page: a sample file is mapped by the AI without a
 * chat, the result is reviewed here, and a clean result is saved under a unique name.
 * Problems cannot be answered in this dialog: fix the file, or map it in the chat.
 */
const UploadImportMappingDialog = ({ isOpen, mappings, onClose, onFinish }: UploadImportMappingDialogProps) => {
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [step, setStep] = useState<Step>('form');
  const [name, setName] = useState('');
  const [kind, setKind] = useState<ImportKind | ''>('');
  const [file, setFile] = useState<File | null>(null);
  const [touched, setTouched] = useState(false);
  const [job, setJob] = useState<AiImportJob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const nameProblem = templateNameProblem(name, mappings);
  const fileProblem = file ? validateAiFile(file) : 'Pilih contoh file Excel.';
  const kindProblem = kind ? null : 'Pilih template tujuan.';

  const reset = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStep('form');
    setName('');
    setKind('');
    setFile(null);
    setTouched(false);
    setJob(null);
    setError(null);
    setSaving(false);
  };

  const close = () => {
    if (saving) return;
    reset();
    onClose();
  };

  const handleMap = async (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    setError(null);
    if (nameProblem || fileProblem || kindProblem || !file || !kind) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setStep('mapping');
    try {
      const mapped = await aiApi.mapSampleFile(file, kind, controller.signal);
      if (controller.signal.aborted) return;
      setJob(mapped);
      setStep('result');
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(getErrorMessage(err, 'File belum bisa dipetakan. Coba lagi sebentar lagi.'));
      setStep('form');
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  };

  const cancelMapping = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStep('form');
  };

  const handleSave = async () => {
    if (!job) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await aiApi.saveImportMapping(job.id, name.trim());
      toast({
        title: 'Template disimpan',
        description: `Ketik @ di AI Assistant lalu pilih “${saved.name}” untuk memakainya.`,
        variant: 'success',
      });
      reset();
      onFinish(true);
    } catch (err) {
      setError(getErrorMessage(err, 'Template belum tersimpan.'));
      setSaving(false);
    }
  };

  const blocked = job !== null && job.issue_count > 0;

  return (
    <Dialog open={isOpen} onOpenChange={close}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Upload template</DialogTitle>
          <DialogDescription>
            AI memetakan kolom contoh file ke template tujuan. Periksa hasilnya, lalu simpan bila bersih. Yang disimpan
            hanya nama kolom dan aturan pemetaannya, bukan isi file.
          </DialogDescription>
        </DialogHeader>

        {step === 'form' && (
          <form onSubmit={(event) => void handleMap(event)} className="space-y-4">
            <div>
              <Label htmlFor="upload-template-name">Nama template</Label>
              <Input
                id="upload-template-name"
                autoFocus
                value={name}
                maxLength={TEMPLATE_NAME_MAX}
                placeholder="Rekap Tagihan Invoice - Ver.1"
                onChange={(event) => setName(event.target.value)}
                className="mt-1"
              />
              {touched && nameProblem && <p className="mt-1 text-xs text-red-500">{nameProblem}</p>}
            </div>

            <div>
              <Label>Template tujuan</Label>
              <Select
                className="mt-1"
                options={KIND_OPTIONS}
                value={kind}
                searchable={false}
                clearable={false}
                placeholder="Pilih template import"
                error={touched && kindProblem !== null}
                onChange={(value) => setKind(isImportKind(value) ? value : '')}
              />
              {touched && kindProblem && <p className="mt-1 text-xs text-red-500">{kindProblem}</p>}
            </div>

            <div>
              <Label>Contoh file</Label>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="mt-1 flex w-full items-center gap-3 rounded-lg border border-dashed border-slate-300 px-4 py-3 text-left transition-colors hover:border-blue-300 hover:bg-blue-50/40"
              >
                <FileSpreadsheet className="h-5 w-5 shrink-0 text-green-700" />
                {file ? (
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-900">{file.name}</span>
                    <span className="block text-xs text-slate-500">{formatFileSize(file.size)} · klik untuk mengganti</span>
                  </span>
                ) : (
                  <span className="text-sm text-slate-600">Pilih file Excel (.xlsx, .xls atau .csv) dengan format yang ingin disimpan</span>
                )}
              </button>
              <input
                ref={fileRef}
                type="file"
                accept={AI_ACCEPT_ATTRIBUTE}
                className="hidden"
                onChange={(event) => {
                  const chosen = event.target.files?.[0];
                  event.target.value = '';
                  if (chosen) setFile(chosen);
                }}
              />
              {(touched || file) && fileProblem && <p className="mt-1 text-xs text-red-500">{fileProblem}</p>}
            </div>

            {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={close}>
                Batal
              </Button>
              <Button type="submit" className="bg-blue-900 hover:bg-blue-800">
                <Sparkles className="mr-2 h-4 w-4" />
                Petakan
              </Button>
            </DialogFooter>
          </form>
        )}

        {step === 'mapping' && (
          <div className="space-y-6">
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <Loader2 className="h-7 w-7 animate-spin text-blue-700" />
              <p className="text-sm font-medium text-slate-900">AI sedang memetakan {file?.name}…</p>
              <p className="text-sm text-slate-500">Biasanya kurang dari satu menit. Biarkan dialog ini terbuka.</p>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={cancelMapping}>
                Batal
              </Button>
            </DialogFooter>
          </div>
        )}

        {step === 'result' && job && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200">
              <FactList
                items={[
                  { label: 'Nama template', value: name.trim() },
                  { label: 'Template tujuan', value: IMPORT_KIND_META[job.kind].template },
                  { label: 'File', value: `${job.source_filename} · sheet ${job.sheet}` },
                  { label: 'Baris data', value: `${job.total_rows} baris` },
                  ...(blocked ? [{ label: 'Bermasalah', value: `${job.issue_rows} baris`, tone: 'amber' as const }] : []),
                ]}
              />
            </div>

            {blocked ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3">
                <p className="flex items-center gap-2 text-sm font-semibold text-amber-900">
                  <TriangleAlert className="h-4 w-4" />
                  Belum bisa disimpan
                </p>
                <p className="mt-1 text-sm text-amber-900">
                  Perbaiki baris berikut di file sumbernya lalu upload lagi, atau petakan file ini lewat AI Assistant agar
                  bisa diperbaiki di chat dan disimpan dari kartunya.
                </p>
                <ul className="mt-2 space-y-1.5">
                  {job.issues.map((issue) => (
                    <li key={`${issue.row}-${issue.field}`} className="text-sm text-slate-700">
                      <span className="font-semibold text-slate-900">Baris {issue.row}</span> ·{' '}
                      <code className="font-mono text-xs">{issue.field}</code>: {issue.message}
                    </li>
                  ))}
                </ul>
                {job.issue_count > job.issues.length && (
                  <p className="mt-2 text-xs text-amber-900">+ {job.issue_count - job.issues.length} masalah lainnya.</p>
                )}
              </div>
            ) : (
              <p className="flex items-start gap-2 rounded-xl border border-green-200 bg-green-50/70 px-4 py-3 text-sm text-green-800">
                <CircleCheck className="mt-0.5 h-4 w-4 shrink-0" />
                Semua {job.total_rows} baris terbaca dan lolos cek ke sistem. Pemetaan ini siap disimpan.
              </p>
            )}

            <div>
              <p className="mb-2 text-sm font-medium text-slate-700">Pemetaan kolom</p>
              <MappingList fields={job.mapping} />
            </div>

            <div>
              <p className="mb-2 text-sm font-medium text-slate-700">Contoh hasil</p>
              <div className="overflow-hidden rounded-xl border border-slate-200 [&>div]:border-t-0">
                <PreviewTable job={job} hiddenNote="tidak ditampilkan" />
              </div>
            </div>

            {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => {
                  setJob(null);
                  setError(null);
                  setStep('form');
                }}
              >
                Kembali
              </Button>
              <Button
                type="button"
                disabled={blocked || saving}
                onClick={() => void handleSave()}
                className="bg-green-600 hover:bg-green-700"
              >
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
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default UploadImportMappingDialog;
