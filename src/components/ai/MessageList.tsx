import { Fragment, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import type { AiMessage, AiUserMessage } from '@/types';
import { formatClock } from '@/utils/aiAssistant';
import { splitMentions } from '@/utils/importMappings';
import { AssistantMessage, type ProposalActions } from './AssistantMessage';
import { FileCard } from './FileChip';

interface MessageListProps {
  messages: AiMessage[];
  streaming: boolean;
  onRetry: () => void;
  actions: ProposalActions;
  /** Shown under the messages (e.g. nothing yet), inside the scroll area. */
  footer?: ReactNode;
}

const UserMessage = ({ message }: { message: AiUserMessage }) => (
  <div className="flex flex-col items-end gap-1.5">
    {message.files.map((file) => (
      <FileCard key={file.id} file={file} />
    ))}
    {message.text && (
      <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-blue-900 px-4 py-2.5 text-[15px] leading-6 text-white">
        {splitMentions(message.text, message.mappings ?? []).map((segment, index) =>
          segment.type === 'mention' ? (
            <span key={index} title="Template mapping" className="inline-block rounded-md bg-white/15 px-1.5 font-medium">
              @{segment.mapping.name}
            </span>
          ) : (
            <Fragment key={index}>{segment.text}</Fragment>
          ),
        )}
      </div>
    )}
    <span className="text-xs text-slate-400">{formatClock(message.created_at)}</span>
  </div>
);

/** Where an import job was last proposed: earlier proposals of it render as a stub. */
const latestProposals = (messages: AiMessage[]): Map<string, string> => {
  const latest = new Map<string, string>();
  messages.forEach((message) => {
    if (message.role !== 'assistant') return;
    message.parts.forEach((part, index) => {
      if (part.type === 'import_proposal') latest.set(part.job.id, `${message.id}:${index}`);
    });
  });
  return latest;
};

const STICK_THRESHOLD = 120;

/** The thread. Follows new content while the reader is at the bottom, and stays put once they scroll up. */
export const MessageList = ({ messages, streaming, onRetry, actions, footer }: MessageListProps) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const latest = useMemo(() => latestProposals(messages), [messages]);
  const lastMessage = messages[messages.length - 1];

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < STICK_THRESHOLD;
  };

  return (
    <div ref={scrollRef} onScroll={handleScroll} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <div className="mx-auto max-w-[800px] space-y-6 px-4 py-6 sm:px-6">
        {messages.map((message) =>
          message.role === 'user' ? (
            <UserMessage key={message.id} message={message} />
          ) : (
            <AssistantMessage
              key={message.id}
              message={message}
              canRetry={!streaming && message === lastMessage}
              onRetry={onRetry}
              isSuperseded={(index) => {
                const part = message.parts[index];
                return part?.type === 'import_proposal' && latest.get(part.job.id) !== `${message.id}:${index}`;
              }}
              actions={actions}
            />
          ),
        )}
        {footer}
      </div>
    </div>
  );
};
