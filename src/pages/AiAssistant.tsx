import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CircleAlert, Plus, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { AI_USES_MOCK, aiApi } from '@/api/ai';
import type { ProposalActions } from '@/components/ai/AssistantMessage';
import { Composer, type ComposerHandle } from '@/components/ai/Composer';
import { ConversationHeader } from '@/components/ai/ConversationHeader';
import { ConversationSearchDialog } from '@/components/ai/ConversationSearchDialog';
import { ConversationTabs, type TabItem } from '@/components/ai/ConversationTabs';
import { EmptyState, type Suggestion } from '@/components/ai/EmptyState';
import { MessageList } from '@/components/ai/MessageList';
import { AI_CONVERSATIONS_KEY, aiMessagesKey, useAiChat, type SendInput } from '@/hooks/useAiChat';
import { useAuth } from '@/hooks/useAuth';
import { useConfirm } from '@/hooks/useConfirm';
import { useConversationTabs } from '@/hooks/useConversationTabs';
import type { AiConversation, AiEffort, UUID } from '@/types';
import { getErrorMessage } from '@/utils/getErrorMessage';
import { readAiEffort, saveAiEffort } from '@/utils/aiAssistant';

const DRAFT_KEY = 'new';

const ThreadSkeleton = () => (
  <div className="mx-auto max-w-[800px] space-y-6 px-4 py-6 sm:px-6" aria-label="Memuat percakapan">
    <div className="ml-auto h-10 w-2/5 animate-pulse rounded-2xl bg-slate-200" />
    <div className="flex gap-3">
      <div className="h-8 w-8 animate-pulse rounded-lg bg-blue-100" />
      <div className="flex-1 space-y-2">
        <div className="h-4 w-3/4 animate-pulse rounded bg-slate-200" />
        <div className="h-4 w-2/3 animate-pulse rounded bg-slate-200" />
        <div className="h-32 animate-pulse rounded-xl bg-white" />
      </div>
    </div>
  </div>
);

/** ChatGPT-style assistant: questions about the data, and Excel files mapped to the import templates. */
const AiAssistant = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const confirm = useConfirm();
  const { toast } = useToast();
  const composerRef = useRef<ComposerHandle>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [deleting, setDeleting] = useState(false);
  const [effort, setEffort] = useState<AiEffort>(readAiEffort)

  const changeEffort = (next: AiEffort) => {
    setEffort(next);
    saveAiEffort(next);
  }

  const conversationsQuery = useQuery({
    queryKey: AI_CONVERSATIONS_KEY,
    queryFn: () => aiApi.listConversations(),
  });
  const conversations = conversationsQuery.data;
  const tabs = useConversationTabs(user?.id, conversations);
  const { openNewConversation } = tabs;
  const chat = useAiChat(useCallback((conversation: AiConversation) => openNewConversation(conversation.id), [openNewConversation]));

  const activeId = tabs.active;
  const draftKey = activeId ?? DRAFT_KEY;
  const messagesQuery = useQuery({
    queryKey: aiMessagesKey(activeId ?? DRAFT_KEY),
    queryFn: () => (activeId ? aiApi.getMessages(activeId) : Promise.reject(new Error('Belum ada percakapan.'))),
    enabled: activeId !== null,
    // The cache is the live copy while an answer streams: never refetch it behind the stream's back.
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: false,
  });

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const byId = useMemo(() => new Map((conversations ?? []).map((c) => [c.id, c])), [conversations]);
  const tabItems: TabItem[] = tabs.open.map((id) => {
    const conversation = byId.get(id);
    return {
      id,
      title: conversation?.title ?? 'Memuat…',
      isFile: Boolean(conversation?.source_filename),
      streaming: chat.streamingIds.has(id),
    };
  });
  const openIds = useMemo(() => new Set(tabs.open), [tabs.open]);
  const activeConversation = (activeId ? byId.get(activeId) : undefined) ?? messagesQuery.data?.conversation;
  const streaming = activeId !== null && chat.streamingIds.has(activeId);

  const startDraft = () => {
    tabs.startDraft();
    window.setTimeout(() => composerRef.current?.focus(), 0);
  };

  const handleSend = async (input: SendInput): Promise<boolean> => {
    try {
      await chat.send(activeId, input, effort);
      setDrafts((current) => ({ ...current, [draftKey]: '' }));
      return true;
    } catch (error) {
      toast({ title: 'Pesan belum terkirim', description: getErrorMessage(error, 'Coba lagi sebentar lagi.'), variant: 'destructive' });
      return false;
    }
  };

  const handleSuggestion = (suggestion: Suggestion) => {
    if (suggestion.needsFile) {
      setDrafts((current) => ({ ...current, [DRAFT_KEY]: suggestion.prompt }));
      composerRef.current?.openFilePicker();
      return;
    }
    void handleSend({ text: suggestion.prompt, files: [], mappings: [] });
  };

  const handleDelete = async () => {
    if (!activeId || !activeConversation) return;
    const ok = await confirm({
      title: 'Hapus percakapan ini?',
      message:
        `“${activeConversation.title}” beserta semua pesan dan file hasil konversinya akan dihapus permanen. ` +
        'Data proyek, transaksi dan invoice di Gatra Budget tidak ikut terhapus.',
      variant: 'danger',
      confirmText: 'Hapus percakapan',
      cancelText: 'Batal',
    });
    if (!ok) return;
    const id: UUID = activeId;
    setDeleting(true);
    try {
      await chat.deleteConversation(id);
      tabs.close(id);
      toast({ title: 'Percakapan dihapus', variant: 'success' });
    } catch (error) {
      toast({ title: 'Percakapan belum terhapus', description: getErrorMessage(error, 'Coba lagi sebentar lagi.'), variant: 'destructive' });
    } finally {
      setDeleting(false);
    }
  };

  const actions: ProposalActions = useMemo(
    () => ({
      applyFix: (jobId, patches) =>
        activeId ? chat.applyFix(activeId, jobId, patches) : Promise.reject(new Error('Percakapan tidak aktif.')),
      commit: (job) => (activeId ? chat.commitJob(activeId, job) : Promise.reject(new Error('Percakapan tidak aktif.'))),
      saveTemplate: (job, name) =>
        activeId ? chat.saveTemplate(activeId, job, name) : Promise.reject(new Error('Percakapan tidak aktif.')),
      refreshJob: (job) =>
        activeId ? chat.refreshJob(activeId, job.id) : Promise.reject(new Error('Percakapan tidak aktif.')),
      deleteTemplate: (job) =>
        activeId ? chat.deleteTemplate(activeId, job) : Promise.reject(new Error('Percakapan tidak aktif.')),
      download: (file) => aiApi.downloadFile(file),
    }),
    [activeId, chat],
  );

  const composer = (
    <div className="shrink-0 px-4 pb-4 pt-2 sm:px-6">
      <div className="mx-auto max-w-[800px]">
        <Composer
          key={draftKey}
          ref={composerRef}
          value={drafts[draftKey] ?? ''}
          onChange={(value) => setDrafts((current) => ({ ...current, [draftKey]: value }))}
          onSend={handleSend}
          onStop={() => activeId && chat.stop(activeId)}
          streaming={streaming}
          disabled={activeId !== null && !messagesQuery.data}
          isAdmin={isAdmin}
          effort={effort}
          onEffortChange={changeEffort}
        />
      </div>
    </div>
  );

  return (
    <div className="flex h-[calc(100dvh-69px)] flex-col bg-slate-100 lg:h-dvh">
      <div className="shrink-0 border-b border-slate-200 bg-white">
        <div className="flex items-center gap-3 px-4 pb-2 pt-5 sm:px-6">
          <h1 className="text-xl font-semibold text-slate-900">AI Assistant</h1>
          {AI_USES_MOCK && (
            <span
              className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-amber-200"
              title="Jawaban dan data berasal dari mock di browser (VITE_AI_MOCK), bukan dari layanan AI."
            >
              Data mock
            </span>
          )}
          <div className="ml-auto flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              className="h-9 w-9"
              onClick={() => setSearchOpen(true)}
              aria-label="Cari percakapan"
              title="Cari percakapan (Ctrl+K)"
            >
              <Search className="h-4 w-4" />
            </Button>
            <Button className="h-9 bg-blue-900 hover:bg-blue-800" onClick={startDraft}>
              <Plus className="h-4 w-4 sm:mr-1.5" />
              <span className="hidden sm:inline">Percakapan baru</span>
            </Button>
          </div>
        </div>
        <ConversationTabs tabs={tabItems} activeId={activeId} onSelect={tabs.activate} onClose={tabs.close} />
      </div>

      {activeId === null ? (
        <>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <EmptyState name={user?.full_name || 'Anda'} disabled={false} onSuggestion={handleSuggestion} />
          </div>
          {composer}
        </>
      ) : (
        <>
          <ConversationHeader conversation={activeConversation} deleting={deleting} onDelete={() => void handleDelete()} />
          {messagesQuery.isError ? (
            <div className="flex min-h-0 flex-1 items-start justify-center overflow-y-auto px-4 py-10">
              <div className="flex max-w-md gap-3 rounded-xl border border-red-200 bg-white p-4">
                <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                <div>
                  <p className="text-sm font-semibold text-slate-900">Percakapan tidak bisa dibuka</p>
                  <p className="mt-0.5 text-sm text-slate-600">
                    {getErrorMessage(messagesQuery.error, 'Layanan AI tidak menjawab.')}
                  </p>
                  <div className="mt-3 flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => void messagesQuery.refetch()}>
                      Coba lagi
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => tabs.close(activeId)}>
                      Tutup tab
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          ) : messagesQuery.data ? (
            <MessageList
              key={activeId}
              messages={messagesQuery.data.messages}
              streaming={streaming}
              onRetry={() => chat.retry(activeId, effort)}
              actions={actions}
            />
          ) : (
            <div className="min-h-0 flex-1 overflow-hidden">
              <ThreadSkeleton />
            </div>
          )}
          {composer}
        </>
      )}

      <ConversationSearchDialog
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        openIds={openIds}
        onOpenConversation={tabs.openConversation}
        onNewConversation={startDraft}
      />
    </div>
  );
};

export default AiAssistant;
