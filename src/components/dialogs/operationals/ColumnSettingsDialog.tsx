import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Save } from 'lucide-react';

export interface ColumnOption {
  key: string;
  label: string;
}

export interface ColumnSettingsDialogProps {
  isOpen: boolean;
  onClose: () => void;
  /** Columns the user may toggle, in display order. */
  columns: ColumnOption[];
  /** Keys currently shown. */
  selected: string[];
  /** Name of the table tab the columns belong to. */
  tabLabel: string;
  /** One more show/hide switch below the columns, for something that is not a column. */
  extraOption: { label: string; checked: boolean };
  onSave: (keys: string[], extraChecked: boolean) => void;
}

const ColumnSettingsDialog = ({
  isOpen,
  onClose,
  columns,
  selected,
  tabLabel,
  extraOption,
  onSave,
}: ColumnSettingsDialogProps) => {
  const [draft, setDraft] = useState<string[]>(selected);
  const [extraDraft, setExtraDraft] = useState(extraOption.checked);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDraft(selected);
      setExtraDraft(extraOption.checked);
      setError(null);
    }
  }, [isOpen, selected, extraOption.checked]);

  const toggle = (key: string) => {
    setError(null);
    setDraft((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const allKeys = columns.map((c) => c.key);

  const save = () => {
    if (draft.length === 0) {
      setError('Pilih minimal satu kolom.');
      return;
    }
    // Keep the table's own column order regardless of click order.
    onSave(allKeys.filter((k) => draft.includes(k)), extraDraft);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Pengaturan</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-slate-500">
          Pilih kolom yang ditampilkan pada tab {tabLabel}. Kolom Bulan selalu tampil. Hasil export mengikuti
          pilihan ini.
        </p>
        <div className="space-y-2">
          {columns.map((c) => (
            <label key={c.key} className="flex items-center gap-3 text-sm text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-300 accent-blue-900"
                checked={draft.includes(c.key)}
                onChange={() => toggle(c.key)}
              />
              {c.label}
            </label>
          ))}
        </div>
        <label className="flex items-center gap-3 border-t border-slate-100 pt-3 text-sm text-slate-800 cursor-pointer">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-slate-300 accent-blue-900"
            checked={extraDraft}
            onChange={() => setExtraDraft((prev) => !prev)}
          />
          {extraOption.label}
        </label>
        {error && <p className="text-red-500 text-xs">{error}</p>}
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setError(null);
              setDraft(allKeys);
              setExtraDraft(true);
            }}
          >
            Pilih semua
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button type="button" onClick={save} className="bg-green-600 hover:bg-green-700">
            <Save className="w-4 h-4 mr-2" />
            Simpan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ColumnSettingsDialog;
