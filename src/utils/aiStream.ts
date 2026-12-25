import type {
  AiAssistantMessage,
  AiImportJob,
  AiMessage,
  AiMessagesResponse,
  AiPart,
  AiStreamEvent,
  AiStreamEventName,
} from '@/types';

const EVENT_NAMES: readonly AiStreamEventName[] = [
  'meta',
  'tool_start',
  'tool_end',
  'text_delta',
  'table',
  'import_proposal',
  'usage',
  'done',
  'error',
];

const isEventName = (name: string): name is AiStreamEventName =>
  (EVENT_NAMES as readonly string[]).includes(name);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Turns one SSE message of the chat stream into a typed event, or null for an
 * unknown event name or a body that is not a JSON object. The payload itself
 * comes from our own service and is trusted to match the contract.
 */
export const parseAiStreamEvent = (name: string, data: string): AiStreamEvent | null => {
  if (!isEventName(name)) return null;
  let body: unknown;
  try {
    body = JSON.parse(data);
  } catch {
    return null;
  }
  if (!isRecord(body)) return null;
  return { ...body, event: name } as AiStreamEvent;
};

export const CONNECTION_LOST_MESSAGE =
  'Koneksi ke layanan AI terputus. Jawaban yang sudah tampil tetap tersimpan.';

/** Applies one stream event to the assistant message being written. */
export const applyStreamEvent = (message: AiAssistantMessage, event: AiStreamEvent): AiAssistantMessage => {
  switch (event.event) {
    case 'tool_start':
      return {
        ...message,
        parts: [...message.parts, { type: 'tool', id: event.id, name: event.name, label: event.label, status: 'running' }],
      };
    case 'tool_end':
      return {
        ...message,
        parts: message.parts.map((part) =>
          part.type === 'tool' && part.id === event.id ? { ...part, status: event.status, label: event.label } : part,
        ),
      };
    case 'text_delta': {
      const last = message.parts[message.parts.length - 1];
      if (last?.type === 'text') {
        return { ...message, parts: [...message.parts.slice(0, -1), { type: 'text', text: last.text + event.text }] };
      }
      return { ...message, parts: [...message.parts, { type: 'text', text: event.text }] };
    }
    case 'table':
      return { ...message, parts: [...message.parts, { type: 'table', table: event.table }] };
    case 'import_proposal':
      return {
        ...message,
        parts: [...message.parts, { type: 'import_proposal', job: event.job, show_mapping: event.show_mapping }],
      };
    case 'done':
      return { ...message, status: 'complete', parts: settleRunningTools(message.parts, 'done') };
    case 'error':
      return failMessage(message, event.message, event.retryable);
    case 'meta':
    case 'usage':
      return message;
  }
};

const settleRunningTools = (parts: AiPart[], status: 'done' | 'error'): AiPart[] =>
  parts.map((part) => (part.type === 'tool' && part.status === 'running' ? { ...part, status } : part));

/** Ends a message with the "Jawaban terhenti" notice. */
export const failMessage = (message: AiAssistantMessage, text: string, retryable: boolean): AiAssistantMessage => ({
  ...message,
  status: 'error',
  parts: [
    ...settleRunningTools(message.parts, 'error'),
    { type: 'notice', tone: 'error', title: 'Jawaban terhenti', message: text, retryable },
  ],
});

/** Ends a message the user stopped; what was already written stays. */
export const stopMessage = (message: AiAssistantMessage): AiAssistantMessage => ({
  ...message,
  status: 'stopped',
  parts: settleRunningTools(message.parts, 'error'),
});

/** Replaces one message (matched by id) in a cached conversation. */
export const replaceMessage = (
  data: AiMessagesResponse,
  id: string,
  update: (message: AiMessage) => AiMessage,
): AiMessagesResponse => ({
  ...data,
  messages: data.messages.map((message) => (message.id === id ? update(message) : message)),
});

/** Puts a newer state of an import job into every proposal of it in the conversation. */
export const replaceJob = (data: AiMessagesResponse, job: AiImportJob): AiMessagesResponse => ({
  ...data,
  messages: data.messages.map((message) => {
    if (message.role !== 'assistant') return message;
    if (!message.parts.some((part) => part.type === 'import_proposal' && part.job.id === job.id)) return message;
    return {
      ...message,
      parts: message.parts.map((part) =>
        part.type === 'import_proposal' && part.job.id === job.id ? { ...part, job } : part,
      ),
    };
  }),
});

/** Text of an answer as the copy button puts it on the clipboard. */
export const messagePlainText = (message: AiAssistantMessage): string =>
  message.parts
    .flatMap((part) => {
      if (part.type === 'text') return [part.text.trim()];
      if (part.type === 'table') {
        const header = part.table.columns.map((c) => c.label).join('\t');
        const rows = [...part.table.rows, ...(part.table.total_row ? [part.table.total_row] : [])].map((row) =>
          part.table.columns.map((c) => String(row[c.key] ?? '')).join('\t'),
        );
        return [[part.table.title, header, ...rows].join('\n')];
      }
      return [];
    })
    .filter((text) => text !== '')
    .join('\n\n');
