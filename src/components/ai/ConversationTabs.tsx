import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, FileSpreadsheet, Loader2, MessageSquare, MessageSquarePlus, X } from 'lucide-react';
import type { UUID } from '@/types';
import { cn } from '@/lib/utils';

export interface TabItem {
  id: UUID;
  title: string;
  isFile: boolean;
  streaming: boolean;
}

interface ConversationTabsProps {
  tabs: TabItem[];
  activeId: UUID | null;
  onSelect: (id: UUID) => void;
  onClose: (id: UUID) => void;
}

const TAB_WIDTH = 208;
const MORE_WIDTH = 132;
const DRAFT_ID = '__draft__';

const TabIcon = ({ tab }: { tab: TabItem }) => {
  if (tab.streaming) return <Loader2 className="h-4 w-4 shrink-0 animate-spin" />;
  if (tab.isFile) return <FileSpreadsheet className="h-4 w-4 shrink-0" />;
  return <MessageSquare className="h-4 w-4 shrink-0" />;
};

/**
 * Open conversations as tabs. The draft "Percakapan baru" sits left-most while
 * it is active. Tabs that do not fit go under "+N lainnya", but the active tab
 * always stays visible.
 */
export const ConversationTabs = ({ tabs, activeId, onSelect, onClose }: ConversationTabsProps) => {
  /** The whole strip; its content width (without padding) decides how many tabs fit. */
  const rowRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);

  useLayoutEffect(() => {
    const el = rowRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(entry.contentRect.width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointer = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const items: (TabItem | { id: typeof DRAFT_ID })[] = activeId === null ? [{ id: DRAFT_ID }, ...tabs] : tabs;
  const activeKey = activeId ?? DRAFT_ID;

  let capacity = width > 0 ? Math.max(1, Math.floor(width / TAB_WIDTH)) : items.length;
  if (items.length > capacity) capacity = Math.max(1, Math.floor((width - MORE_WIDTH) / TAB_WIDTH));
  let visible = items.slice(0, capacity);
  if (!visible.some((item) => item.id === activeKey)) {
    const active = items.find((item) => item.id === activeKey);
    if (active) visible = [...visible.slice(0, capacity - 1), active];
  }
  const visibleIds = new Set(visible.map((item) => item.id));
  const hidden = tabs.filter((tab) => !visibleIds.has(tab.id));

  return (
    <div ref={rowRef} className="flex items-end gap-1 px-4 sm:px-6" role="tablist" aria-label="Percakapan terbuka">
      <div className="flex min-w-0 flex-1 items-end overflow-hidden">
        {visible.map((item) => {
          const active = item.id === activeKey;
          if (!('title' in item)) {
            return (
              <div
                key={DRAFT_ID}
                role="tab"
                aria-selected
                className="flex h-11 shrink-0 items-center gap-2 border-b-2 border-blue-900 px-3 text-sm font-medium text-blue-900"
                style={{ width: TAB_WIDTH }}
              >
                <MessageSquarePlus className="h-4 w-4 shrink-0" />
                <span className="truncate">Percakapan baru</span>
              </div>
            );
          }
          return (
            <div
              key={item.id}
              className={cn(
                'group flex h-11 shrink-0 items-center gap-1 border-b-2 pl-3 pr-2 text-sm transition-colors',
                active
                  ? 'border-blue-900 font-medium text-blue-900'
                  : 'border-transparent text-slate-500 hover:bg-slate-50 hover:text-slate-800',
              )}
              style={{ width: TAB_WIDTH }}
            >
              <button
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelect(item.id)}
                title={item.title}
                className="flex h-full min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-300"
              >
                <TabIcon tab={item} />
                <span className="truncate">{item.title}</span>
              </button>
              <button
                type="button"
                onClick={() => onClose(item.id)}
                aria-label={`Tutup tab ${item.title}`}
                title="Tutup tab"
                className={cn(
                  'grid h-6 w-6 shrink-0 place-items-center rounded-md transition-colors',
                  active ? 'bg-blue-50 text-blue-900 hover:bg-blue-100' : 'text-slate-400 hover:bg-slate-200 hover:text-slate-700',
                )}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      {hidden.length > 0 && (
        <div ref={menuRef} className="relative shrink-0 pb-1.5">
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            className="flex h-8 items-center gap-1 rounded-md px-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100"
          >
            +{hidden.length} lainnya
            <ChevronDown className={cn('h-4 w-4 transition-transform', menuOpen && 'rotate-180')} />
          </button>
          {menuOpen && (
            <div role="menu" className="absolute right-0 top-full z-30 mt-1 w-72 rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
              {hidden.map((tab) => (
                <div key={tab.id} className="flex items-center gap-1 px-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onSelect(tab.id);
                      setMenuOpen(false);
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <span className="text-slate-400">
                      <TabIcon tab={tab} />
                    </span>
                    <span className="truncate">{tab.title}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onClose(tab.id)}
                    aria-label={`Tutup tab ${tab.title}`}
                    className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
