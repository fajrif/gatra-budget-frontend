import { useImperativeHandle, useLayoutEffect, useRef, useState, type KeyboardEvent, type Ref } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUp, AtSign, ChevronDown, FileCog, Gauge, Paperclip, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { aiApi } from '@/api/ai';
import type { SendInput } from '@/hooks/useAiChat';
import { useImportMappings } from '@/hooks/useImportMappings';
import {
  AI_ACCEPT_ATTRIBUTE,
  AI_EFFORT_OPTIONS,
  formatRelativeDay,
  IMPORT_KIND_META,
  isAiEffort,
  validateAiFile,
} from '@/utils/aiAssistant';
import { getErrorMessage } from '@/utils/getErrorMessage';
import { filterMappings, mentionAt, mentionedMappings, mentionToken, splitMentions } from '@/utils/importMappings';
import { cn } from '@/lib/utils';
import { AttachmentChip, type Attachment } from './FileChip';
import type { AiEffort, AiImportMapping } from '@/types';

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
const MENTION_LIMIT = 8;
const MENTION_LIST_ID = 'ai-mention-list';

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

const mappingMeta = (mapping: AiImportMapping) =>
  [
    IMPORT_KIND_META[mapping.kind].template,
    `${mapping.headers.length} kolom`,
    mapping.last_used_at ? `terakhir dipakai ${lowerFirst(formatRelativeDay(mapping.last_used_at))}` : 'belum pernah dipakai',
  ].join(' · ');

export const Composer = ({ ref, value, onChange, onSend, onStop, streaming, disabled = false, isAdmin, effort, onEffortChange }: ComposerProps) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [attachment, setAttachment] = useState<Attachment | null>(null);
  const [sending, setSending] = useState(false);
  const uploadToken = useRef(0);
  const backdropRef = useRef<HTMLDivElement>(null);
  /** Caret to restore after a mention is inserted (the value changes first). */
  const nextCaret = useRef<number | null>(null);
  const [caret, setCaret] = useState(0);
  const [highlight, setHighlight] = useState(0);
  /** The `@` the user closed the list for with Escape. */
  const [dismissedAt, setDismissedAt] = useState<number | null>(null);
  const mappingsQuery = useImportMappings();
  const mappings = mappingsQuery.data ?? [];

  const mention = disabled ? null : mentionAt(value, caret);
  const options = mention ? filterMappings(mappings, mention.query).slice(0, MENTION_LIMIT) : [];
  // A query with a space and no match is ordinary text after an "@", not a mention.
  const mentionOpen =
    mention !== null && mention.start !== dismissedAt && (options.length > 0 || !mention.query.includes(' '));
  const active = Math.min(highlight, Math.max(options.length - 1, 0));

  useImperativeHandle(ref, () => ({
    focus: () => textareaRef.current?.focus(),
    openFilePicker: () => fileRef.current?.click(),
  }));

  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT)}px`;
    if (nextCaret.current !== null) {
      el.focus();
      el.setSelectionRange(nextCaret.current, nextCaret.current);
      nextCaret.current = null;
    }
  }, [value]);

  const replaceText = (next: string, caretAt: number) => {
    nextCaret.current = caretAt;
    setCaret(caretAt);
    setHighlight(0);
    onChange(next);
  };

  const pickMapping = (mapping: AiImportMapping) => {
    if (!mention) return;
    const token = `${mentionToken(mapping.name)} `;
    const rest = value.slice(caret).replace(/^ /, '');
    replaceText(value.slice(0, mention.start) + token + rest, mention.start + token.length);
  };

  /** The "Template" button: types an "@" at the caret, which opens the list. */
  const startMention = () => {
    const at = textareaRef.current?.selectionStart ?? value.length;
    const insert = at > 0 && !/\s/.test(value.charAt(at - 1)) ? ' @' : '@';
    setDismissedAt(null);
    replaceText(value.slice(0, at) + insert + value.slice(at), at + insert.length);
  };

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
      const ok = await onSend({
        text: value.trim() || FILE_ONLY_MESSAGE,
        files: readyFile ? [readyFile] : [],
        mappings: mentionedMappings(value, mappings),
      });
      if (ok) setAttachment(null);
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (mentionOpen && mention) {
      const picked = options[active];
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        if (options.length > 0) setHighlight((active + (event.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length);
        return;
      }
      if (picked && (event.key === 'Tab' || (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing))) {
        event.preventDefault();
        pickMapping(picked);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        setDismissedAt(mention.start);
        return;
      }
    }
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void handleSend();
    }
  };

  return (
    <div className="relative">
      {mentionOpen && mention && (
        <div className="absolute inset-x-0 bottom-full z-20 mb-2 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-3 py-2 text-xs text-slate-500">
            <span className="font-medium text-slate-700">Template mapping</span>
            <span className="hidden sm:inline">↑↓ pilih · Enter pakai · Esc tutup</span>
          </div>
          {mappingsQuery.isLoading ? (
            <p className="px-3 py-3 text-sm text-slate-500">Memuat template…</p>
          ) : mappingsQuery.isError ? (
            <p className="px-3 py-3 text-sm text-red-600">Daftar template belum bisa dimuat.</p>
          ) : options.length === 0 ? (
            <p className="px-3 py-3 text-sm text-slate-500">
              {mappings.length === 0 ? 'Belum ada template tersimpan. ' : `Tidak ada template “${mention.query.trim()}”. `}
              Simpan dari kartu Hasil Mapping, atau upload contoh file di{' '}
              <Link to="/import-mappings" className="font-medium text-blue-700 hover:underline">
                Template Mapping
              </Link>
              .
            </p>
          ) : (
            <ul id={MENTION_LIST_ID} role="listbox" aria-label="Template mapping" className="max-h-64 overflow-y-auto py-1">
              {options.map((mapping, index) => (
                <li key={mapping.id} id={`${MENTION_LIST_ID}-${index}`} role="option" aria-selected={index === active}>
                  <button
                    type="button"
                    tabIndex={-1}
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setHighlight(index)}
                    onClick={() => pickMapping(mapping)}
                    className={cn(
                      'flex w-full items-start gap-3 px-3 py-2 text-left transition-colors',
                      index === active ? 'bg-blue-50' : 'hover:bg-slate-50',
                    )}
                  >
                    <FileCog className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-slate-900">{mapping.name}</span>
                      <span className="block truncate text-xs text-slate-500">{mappingMeta(mapping)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm transition focus-within:border-blue-300 focus-within:ring-4 focus-within:ring-blue-100">
        {attachment && (
          <div className="px-3 pt-3">
            <AttachmentChip attachment={attachment} onRemove={removeAttachment} />
          </div>
        )}
        <label htmlFor="ai-composer" className="sr-only">
          Pesan untuk AI Assistant
        </label>
        <div className="relative">
          {/* Mentions are shaded on a copy of the text behind the transparent textarea. */}
          <div
            ref={backdropRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden whitespace-pre-wrap break-words px-4 pb-2 pt-3.5 text-[15px] leading-6 text-transparent"
          >
            {splitMentions(value, mappings).map((segment, index) =>
              segment.type === 'mention' ? (
                <span key={index} className="rounded-[3px] bg-blue-100 shadow-[0_0_0_2px_#dbeafe]">
                  {segment.text}
                </span>
              ) : (
                <span key={index}>{segment.text}</span>
              ),
            )}
          </div>
          <textarea
            id="ai-composer"
            ref={textareaRef}
            rows={1}
            value={value}
            disabled={disabled}
            role="combobox"
            aria-expanded={mentionOpen && options.length > 0}
            aria-controls={mentionOpen && options.length > 0 ? MENTION_LIST_ID : undefined}
            aria-activedescendant={mentionOpen && options.length > 0 ? `${MENTION_LIST_ID}-${active}` : undefined}
            aria-autocomplete="list"
            onChange={(event) => {
              setCaret(event.target.selectionStart);
              setHighlight(0);
              onChange(event.target.value);
            }}
            onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
            onScroll={(event) => {
              if (backdropRef.current) backdropRef.current.scrollTop = event.currentTarget.scrollTop;
            }}
            onKeyDown={handleKeyDown}
            placeholder={
              streaming
                ? 'Menjawab... tekan stop untuk menghentikan'
                : 'Tanya data anggaran, lampirkan file Excel, atau ketik @ untuk memakai template mapping...'
            }
            className="relative block w-full resize-none bg-transparent px-4 pb-2 pt-3.5 text-[15px] leading-6 text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:cursor-not-allowed"
          />
        </div>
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
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 rounded-full px-3 text-slate-600"
            disabled={disabled || streaming}
            title="Pakai template mapping yang tersimpan (ketik @)"
            onClick={startMention}
          >
            <AtSign className="mr-1.5 h-3.5 w-3.5" />
            Template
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
