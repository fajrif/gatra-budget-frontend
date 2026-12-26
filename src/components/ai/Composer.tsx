import { useImperativeHandle, useLayoutEffect, useRef, useState, type KeyboardEvent, type Ref } from 'react';
import { ArrowUp, ChevronDown, Gauge, Paperclip, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { aiApi } from '@/api/ai';
import type { SendInput } from '@/hooks/useAiChat';
import { AI_ACCEPT_ATTRIBUTE, AI_EFFORT_OPTIONS, isAiEffort, validateAiFile } from '@/utils/aiAssistant';
import { getErrorMessage } from '@/utils/getErrorMessage';
import { cn } from '@/lib/utils';
import { AttachmentChip, type Attachment } from './FileChip';
import type { AiEffort } from '@/types';

export interface ComposerHandle {
  focus: () => void;
  openFilePicker: () => void;
}

interface ComposerProps {
  ref?: Ref<ComposerHandle>;
  value: string;
  onChange: (value: string) => void;
  /** Resolves true when the message was accepted (the composer then clears its attachment). */
  onSend: (input: SendInput) => Promise<boolean>;
  onStop: () => void;
  streaming: boolean;
  disabled?: boolean;
  isAdmin: boolean;
  effort: AiEffort;
  onEffortChange: (effort: AiEffort) => void;
}

const MAX_HEIGHT = 200;
const FILE_ONLY_MESSAGE = 'Ubah file ini ke template import yang sesuai, lalu cek datanya.';

export const Composer = ({ ref, value, onChange, onSend, onStop, streaming, disabled = false, isAdmin, effort, onEffortChange }: ComposerProps) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [attachment, setAttachment] = useState<Attachment | null>(null);
  const [sending, setSending] = useState(false);
  const uploadToken = useRef(0);

  useImperativeHandle(ref, () => ({
    focus: () => textareaRef.current?.focus(),
    openFilePicker: () => fileRef.current?.click(),
  }));

  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT)}px`;
  }, [value]);

  const uploading = attachment?.status === 'uploading';
  const readyFile = attachment?.status === 'ready' ? attachment.file : null;
  const canSend = !disabled && !streaming && !sending && !uploading && (value.trim() !== '' || readyFile !== null);

  const handleFile = async (file: File) => {
    const problem = validateAiFile(file);
    if (problem) {
      setAttachment({ status: 'rejected', name: file.name, message: problem });
      return;
    }
    const token = ++uploadToken.current;
    setAttachment({ status: 'uploading', name: file.name });
    try {
      const uploaded = await aiApi.uploadFile(file);
      if (token === uploadToken.current) setAttachment({ status: 'ready', file: uploaded });
    } catch (error) {
      if (token === uploadToken.current) {
        setAttachment({ status: 'rejected', name: file.name, message: getErrorMessage(error, 'File gagal diunggah.') });
      }
    }
  };

  const removeAttachment = () => {
    uploadToken.current += 1;
    setAttachment(null);
  };

  const handleSend = async () => {
    if (!canSend) return;
    setSending(true);
    try {
      const ok = await onSend({ text: value.trim() || FILE_ONLY_MESSAGE, files: readyFile ? [readyFile] : [] });
      if (ok) setAttachment(null);
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void handleSend();
    }
  };

  return (
    <div>
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm transition focus-within:border-blue-300 focus-within:ring-4 focus-within:ring-blue-100">
        {attachment && (
          <div className="px-3 pt-3">
            <AttachmentChip attachment={attachment} onRemove={removeAttachment} />
          </div>
        )}
        <label htmlFor="ai-composer" className="sr-only">
          Pesan untuk AI Assistant
        </label>
        <textarea
          id="ai-composer"
          ref={textareaRef}
          rows={1}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            streaming
              ? 'Menjawab... tekan stop untuk menghentikan'
              : 'Tanya data anggaran, atau lampirkan file Excel untuk diubah ke template import...'
          }
          className="block w-full resize-none bg-transparent px-4 pb-2 pt-3.5 text-[15px] leading-6 text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:cursor-not-allowed"
        />
        <div className="flex items-center gap-2 px-3 pb-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 rounded-full px-3 text-slate-600"
            disabled={disabled || streaming || uploading}
            onClick={() => fileRef.current?.click()}
          >
            <Paperclip className="mr-1.5 h-3.5 w-3.5" />
            Lampirkan Excel
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept={AI_ACCEPT_ATTRIBUTE}
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void handleFile(file);
            }}
          />
          <div className="relative">
            <Gauge className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <select
              aria-label="Ketelitian jawaban"
              title="Seberapa dalam AI berpikir sebelum menjawab. Makin teliti, makin lama dan mahal."
              value={effort}
              disabled={disabled}
              onChange={(event) => {
                if (isAiEffort(event.target.value)) onEffortChange(event.target.value);
              }}
              className="h-8 cursor-pointer appearance-none rounded-full border border-input bg-background pl-8 pr-8 text-sm font-medium text-slate-600 transition-colors hover:bg-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-200 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {AI_EFFORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          </div>
          {streaming ? (
            <button
              type="button"
              onClick={onStop}
              aria-label="Hentikan jawaban"
              title="Hentikan jawaban"
              className="ml-auto grid h-9 w-9 place-items-center rounded-full bg-blue-900 text-white transition-colors hover:bg-blue-800"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleSend()}
              disabled={!canSend}
              aria-label="Kirim pesan"
              title="Kirim (Enter)"
              className={cn(
                'ml-auto grid h-9 w-9 place-items-center rounded-full transition-colors',
                canSend ? 'bg-blue-900 text-white hover:bg-blue-800' : 'bg-slate-200 text-slate-400',
              )}
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
      <p className="mt-2 text-center text-xs text-slate-500">
        {isAdmin
          ? 'Anda masuk sebagai admin, jadi laporan dan query data juga tersedia. AI bisa keliru: periksa angka sebelum dipakai.'
          : 'AI bisa keliru: periksa angka sebelum dipakai. Laporan margin dan sisa anggaran hanya tersedia untuk admin.'}
      </p>
    </div>
  );
};
