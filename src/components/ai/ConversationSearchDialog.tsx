import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { FileSpreadsheet, Loader2, MessageSquare, Plus, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { aiApi } from '@/api/ai';
import type { AiConversationHit, UUID } from '@/types';
import { formatRelativeDay, highlightSegments } from '@/utils/aiAssistant';
import { cn } from '@/lib/utils';

interface ConversationSearchDialogProps {
  open: boolean;
  onClose: () => void;
  openIds: ReadonlySet<UUID>;
  onOpenConversation: (id: UUID) => void;
  onNewConversation: () => void;
}

const Highlighted = ({ text, query }: { text: string; query: string }) => (
  <>
    {highlightSegments(text, query).map((segment, index) =>
      segment.match ? (
        <mark key={index} className="rounded-sm bg-yellow-200 px-0.5 text-inherit">
          {segment.text}
        </mark>
      ) : (
        <span key={index}>{segment.text}</span>
      ),
    )}
  </>
);

const Kbd = ({ children }: { children: string }) => (
  <kbd className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-sans text-[11px] text-slate-500">{children}</kbd>
);

const useDebounced = (value: string, delay: number): string => {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
};

const SearchPanel = ({ onClose, openIds, onOpenConversation, onNewConversation }: Omit<ConversationSearchDialogProps, 'open'>) => {
  const [query, setQuery] = useState('');
  const [highlight, setHighlight] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const q = useDebounced(query.trim(), 220);

  const { data, isFetching, isError } = useQuery({
    queryKey: ['ai-conversations', 'search', q],
    queryFn: () => aiApi.listConversations(q || undefined),
    placeholderData: keepPreviousData,
  });
  const results: AiConversationHit[] = data ?? [];
  const active = Math.min(highlight, Math.max(results.length - 1, 0));

  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const open = (id: UUID) => {
    onOpenConversation(id);
    onClose();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setHighlight(Math.min(active + 1, results.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setHighlight(Math.max(active - 1, 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const hit = results[active];
      if (hit) open(hit.id);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cari percakapan"
      className="relative z-50 mx-4 mt-[10vh] flex max-h-[70vh] w-full max-w-[640px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
    >
      <div className="flex items-center gap-3 border-b border-slate-100 px-4">
        {isFetching ? <Loader2 className="h-4 w-4 shrink-0 animate-spin text-slate-400" /> : <Search className="h-4 w-4 shrink-0 text-slate-400" />}
        <input
          autoFocus
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setHighlight(0);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Cari judul atau isi percakapan…"
          aria-label="Kata kunci"
          className="h-14 min-w-0 flex-1 bg-transparent text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none"
        />
        <Kbd>Esc</Kbd>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {isError ? (
          <p className="px-3 py-8 text-center text-sm text-slate-500">Percakapan tidak bisa dimuat. Tutup lalu coba lagi.</p>
        ) : results.length === 0 && data ? (
          q ? (
            <div className="flex flex-col items-center px-6 py-10 text-center">
              <p className="max-w-sm text-sm text-slate-600">
                Tidak ada percakapan yang memuat “{q}”. Coba kata lain, atau mulai percakapan baru untuk menanyakannya.
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={() => {
                  onNewConversation();
                  onClose();
                }}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Percakapan baru
              </Button>
            </div>
          ) : (
            <p className="px-3 py-8 text-center text-sm text-slate-500">Belum ada percakapan.</p>
          )
        ) : (
          <ul ref={listRef} className="space-y-0.5">
            {results.map((hit, index) => {
              const isActive = index === active;
              return (
                <li key={hit.id}>
                  <button
                    type="button"
                    data-active={isActive}
                    onMouseMove={() => setHighlight(index)}
                    onClick={() => open(hit.id)}
                    className={cn('flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left', isActive && 'bg-blue-50')}
                  >
                    <div
                      className={cn(
                        'mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg',
                        isActive ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-500',
                      )}
                    >
                      {hit.source_filename ? <FileSpreadsheet className="h-4 w-4" /> : <MessageSquare className="h-4 w-4" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className={cn('truncate text-sm font-medium', isActive ? 'text-blue-900' : 'text-slate-900')}>
                        <Highlighted text={hit.title} query={q} />
                      </p>
                      {hit.snippet && (
                        <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-slate-500">
                          <Highlighted text={hit.snippet} query={q} />
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="text-xs text-slate-400">{formatRelativeDay(hit.last_message_at ?? hit.created_at)}</span>
                      {!openIds.has(hit.id) && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">Tab ditutup</span>
                      )}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="flex items-center gap-4 border-t border-slate-100 bg-slate-50 px-4 py-2.5 text-xs text-slate-500">
        <span>{data ? `${results.length} percakapan${q ? ' cocok' : ''}` : 'Memuat…'}</span>
        <span className="ml-auto flex items-center gap-1.5">
          <Kbd>↑↓</Kbd> pilih
        </span>
        <span className="flex items-center gap-1.5">
          <Kbd>Enter</Kbd> buka
        </span>
        <span className="flex items-center gap-1.5">
          <Kbd>Esc</Kbd> tutup
        </span>
      </div>
    </div>
  );
};

/** Search over every conversation (open or closed); opening one adds it as a tab. */
export const ConversationSearchDialog = ({ open, ...props }: ConversationSearchDialogProps) => {
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center">
      <div className="fixed inset-0 bg-slate-900/40" onClick={props.onClose} aria-hidden />
      <SearchPanel {...props} />
    </div>
  );
};
