import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AiConversation, UUID } from '@/types';

/**
 * Which conversations are open as tabs on the AI Assistant page and which one
 * is active. `active === null` is the draft "Percakapan baru". Kept per user in
 * localStorage (`ai-assistant-tabs:<userId>`), which logout does not clear, so
 * the same tabs come back after signing in again. Closing a tab never deletes
 * the conversation; it can be reopened from search.
 */
export interface TabsState {
  open: UUID[];
  active: UUID | null;
}

const EMPTY: TabsState = { open: [], active: null };

const storageKey = (userId: string) => `ai-assistant-tabs:${userId}`;

const readTabs = (userId: string | undefined): TabsState => {
  if (!userId) return EMPTY;
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(storageKey(userId)) ?? 'null');
    if (typeof parsed !== 'object' || parsed === null) return EMPTY;
    const open = 'open' in parsed && Array.isArray(parsed.open) ? parsed.open.filter((id): id is string => typeof id === 'string') : [];
    const active = 'active' in parsed && typeof parsed.active === 'string' && open.includes(parsed.active) ? parsed.active : null;
    return { open, active };
  } catch {
    return EMPTY;
  }
};

export interface ConversationTabs extends TabsState {
  activate: (id: UUID | null) => void;
  /** Opens a closed conversation as the right-most tab, or switches to it when already open. */
  openConversation: (id: UUID) => void;
  /** A conversation just created from the draft takes the draft's place: the left-most tab. */
  openNewConversation: (id: UUID) => void;
  /** Closes a tab; when it was active, its right (else left) neighbour opens, or the draft. */
  close: (id: UUID) => void;
  startDraft: () => void;
}

/** Tabs whose conversation no longer exists (deleted elsewhere) are dropped once the list has loaded. */
const prune = (state: TabsState, known: Set<UUID> | null): TabsState => {
  if (!known) return state;
  const open = state.open.filter((id) => known.has(id));
  const active = state.active && open.includes(state.active) ? state.active : null;
  return open.length === state.open.length && active === state.active ? state : { open, active };
};

export const useConversationTabs = (
  userId: string | undefined,
  conversations: AiConversation[] | undefined,
): ConversationTabs => {
  const [raw, setRaw] = useState<TabsState>(() => readTabs(userId));

  const known = useMemo(() => (conversations ? new Set(conversations.map((c) => c.id)) : null), [conversations]);
  const state = useMemo(() => prune(raw, known), [raw, known]);

  useEffect(() => {
    if (userId) localStorage.setItem(storageKey(userId), JSON.stringify(state));
  }, [userId, state]);

  const update = useCallback(
    (next: (current: TabsState) => TabsState) => setRaw((current) => next(prune(current, known))),
    [known],
  );

  const activate = useCallback((id: UUID | null) => update((s) => ({ ...s, active: id })), [update]);

  const openConversation = useCallback(
    (id: UUID) => update((s) => ({ open: s.open.includes(id) ? s.open : [...s.open, id], active: id })),
    [update],
  );

  const openNewConversation = useCallback(
    (id: UUID) => update((s) => ({ open: [id, ...s.open.filter((x) => x !== id)], active: id })),
    [update],
  );

  const close = useCallback(
    (id: UUID) =>
      update((s) => {
        const index = s.open.indexOf(id);
        if (index === -1) return s;
        const open = s.open.filter((x) => x !== id);
        const active = s.active === id ? (open[index] ?? open[index - 1] ?? null) : s.active;
        return { open, active };
      }),
    [update],
  );

  const startDraft = useCallback(() => update((s) => ({ ...s, active: null })), [update]);

  return { ...state, activate, openConversation, openNewConversation, close, startDraft };
};
