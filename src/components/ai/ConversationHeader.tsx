import { Clock3, Loader2, MessagesSquare, Paperclip, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { AiConversation } from '@/types';
import { formatStartedAt } from '@/utils/aiAssistant';

interface ConversationHeaderProps {
  conversation: AiConversation | undefined;
  deleting: boolean;
  onDelete: () => void;
}

/** Title bar of the open conversation, aligned to the thread column. */
export const ConversationHeader = ({ conversation, deleting, onDelete }: ConversationHeaderProps) => (
  <div className="shrink-0 border-b border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)]">
    <div className="mx-auto flex max-w-[800px] items-center gap-4 px-4 py-3 sm:px-6">
      {conversation ? (
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-semibold text-slate-900" title={conversation.title}>
            {conversation.title}
          </h2>
          <div className="mt-0.5 flex min-w-0 items-center gap-4 text-xs text-slate-500">
            <span className="inline-flex shrink-0 items-center gap-1.5">
              <Clock3 className="h-3.5 w-3.5" />
              {formatStartedAt(conversation.created_at)}
            </span>
            {conversation.source_filename ? (
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <Paperclip className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{conversation.source_filename}</span>
              </span>
            ) : (
              <span className="inline-flex shrink-0 items-center gap-1.5">
                <MessagesSquare className="h-3.5 w-3.5" />
                {conversation.message_count} pesan
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className="min-w-0 flex-1 space-y-2" aria-hidden>
          <div className="h-5 w-64 animate-pulse rounded bg-slate-200" />
          <div className="h-3 w-40 animate-pulse rounded bg-slate-100" />
        </div>
      )}
      <Button
        variant="outline"
        size="sm"
        className="h-9 shrink-0 border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
        disabled={!conversation || deleting}
        onClick={onDelete}
      >
        {deleting ? <Loader2 className="h-4 w-4 animate-spin sm:mr-1.5" /> : <Trash2 className="h-4 w-4 sm:mr-1.5" />}
        <span className="hidden sm:inline">Hapus percakapan</span>
      </Button>
    </div>
  </div>
);
