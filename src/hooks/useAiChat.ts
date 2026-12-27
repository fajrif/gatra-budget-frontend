import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { aiApi, jobFromError } from '@/api/ai';
import type {
  AiAssistantMessage,
  AiConversation,
  AiConversationHit,
  AiFileRef,
  AiImportJob,
  AiImportMapping,
  AiMappingRef,
  AiMessagesResponse,
  AiRowPatch,
  AiUserMessage,
  AiEffort,
  UUID,
} from '@/types';
import {
  applyStreamEvent,
  CONNECTION_LOST_MESSAGE,
  failMessage,
  replaceJob,
  replaceMessage,
  stopMessage,
} from '@/utils/aiStream';
import { getErrorMessage } from '@/utils/getErrorMessage';
import { IMPORT_MAPPINGS_KEY } from '@/hooks/useImportMappings';

export const AI_CONVERSATIONS_KEY = ['ai-conversations'] as const;
export const aiMessagesKey = (id: UUID) => ['ai-messages', id] as const;

export interface SendInput {
  text: string;
  files: AiFileRef[];
  /** Template Mappings mentioned in the text with `@`. */
  mappings: AiMappingRef[];
}

export interface AiChat {
  /** Conversations with an answer being streamed right now. */
  streamingIds: ReadonlySet<UUID>;
  /** Sends a message; with `conversationId === null` it first creates the conversation. Resolves once streaming starts. */
  send: (conversationId: UUID | null, input: SendInput, effort: AiEffort) => Promise<UUID>;
  stop: (conversationId: UUID) => void;
  /** Sends the conversation's last user message again. */
  retry: (conversationId: UUID, effort: AiEffort) => void;
  deleteConversation: (conversationId: UUID) => Promise<void>;
  applyFix: (conversationId: UUID, jobId: UUID, patches: AiRowPatch[]) => Promise<AiImportJob>;
  commitJob: (conversationId: UUID, job: AiImportJob) => Promise<AiImportJob>;
  /** Saves how a job was mapped as a Template Mapping; the card then shows it. */
  saveTemplate: (conversationId: UUID, job: AiImportJob, name: string) => Promise<AiImportMapping>;
  /** Reads a job again (its template was renamed elsewhere) and updates its cards. */
  refreshJob: (conversationId: UUID, jobId: UUID) => Promise<AiImportJob>;
  /** Deletes the template the job was saved as; the card may then be saved again. */
  deleteTemplate: (conversationId: UUID, job: AiImportJob) => Promise<void>;
}

/**
 * Sending, streaming and import-job actions of the AI Assistant. Stream events
 * are written into the React Query cache of the conversation, so an answer
 * keeps streaming while the user looks at another tab. Streams still running
 * when the page unmounts are stopped (the service keeps what was written).
 */
export const useAiChat = (onConversationCreated: (conversation: AiConversation) => void): AiChat => {
  const queryClient = useQueryClient();
  const controllers = useRef(new Map<UUID, AbortController>());
  const [streamingIds, setStreamingIds] = useState<ReadonlySet<UUID>>(() => new Set());

  useEffect(() => {
    const running = controllers.current;
    return () => running.forEach((controller) => controller.abort());
  }, []);

  const setMessages = useCallback(
    (id: UUID, update: (data: AiMessagesResponse) => AiMessagesResponse) =>
      queryClient.setQueryData<AiMessagesResponse>(aiMessagesKey(id), (data) => (data ? update(data) : data)),
    [queryClient],
  );

  const upsertConversation = useCallback(
    (conversation: AiConversation) =>
      queryClient.setQueryData<AiConversationHit[]>(AI_CONVERSATIONS_KEY, (list) => {
        if (!list) return list;
        const hit: AiConversationHit = { ...conversation, snippet: null };
        return list.some((c) => c.id === conversation.id)
          ? list.map((c) => (c.id === conversation.id ? hit : c))
          : [hit, ...list];
      }),
    [queryClient],
  );

  const setStreaming = useCallback((id: UUID, on: boolean) => {
    setStreamingIds((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const runStream = useCallback(
    async (conversationId: UUID, input: SendInput, effort: AiEffort) => {
      if (controllers.current.has(conversationId)) return;
      const controller = new AbortController();
      controllers.current.set(conversationId, controller);
      setStreaming(conversationId, true);

      const stamp = Date.now();
      const pendingUserId = `pending-user-${stamp}`;
      let assistantId = `pending-assistant-${stamp}`;
      const createdAt = new Date().toISOString();
      setMessages(conversationId, (data) => ({
        ...data,
        messages: [
          ...data.messages,
          { id: pendingUserId, role: 'user', created_at: createdAt, text: input.text, files: input.files, mappings: input.mappings },
          { id: assistantId, role: 'assistant', created_at: createdAt, parts: [], status: 'streaming' },
        ],
      }));

      const updateAssistant = (update: (message: AiAssistantMessage) => AiAssistantMessage) =>
        setMessages(conversationId, (data) =>
          replaceMessage(data, assistantId, (message) => (message.role === 'assistant' ? update(message) : message)),
        );
      const whileStreaming = (update: (message: AiAssistantMessage) => AiAssistantMessage) =>
        updateAssistant((message) => (message.status === 'streaming' ? update(message) : message));

      try {
        await aiApi.streamChat(
          conversationId,
          {
            message: input.text,
            effort: effort,
            file_ids: input.files.map((file) => file.id),
            mapping_ids: input.mappings.map((mapping) => mapping.id),
          },
          {
            signal: controller.signal,
            onEvent: (event) => {
              if (event.event === 'meta') {
                const previousId = assistantId;
                assistantId = event.assistant_message_id;
                setMessages(conversationId, (data) => ({
                  ...data,
                  conversation: event.conversation,
                  messages: data.messages.map((message) => {
                    if (message.id === pendingUserId) return event.user_message;
                    if (message.id === previousId) return { ...message, id: event.assistant_message_id };
                    return message;
                  }),
                }));
                upsertConversation(event.conversation);
                return;
              }
              updateAssistant((message) => applyStreamEvent(message, event));
            },
          },
        );
        // The stream closed without `done` or `error`: the connection dropped.
        whileStreaming((message) => failMessage(message, CONNECTION_LOST_MESSAGE, true));
      } catch (error) {
        if (controller.signal.aborted) whileStreaming(stopMessage);
        else whileStreaming((message) => failMessage(message, getErrorMessage(error, CONNECTION_LOST_MESSAGE), true));
      } finally {
        controllers.current.delete(conversationId);
        setStreaming(conversationId, false);
        void queryClient.invalidateQueries({ queryKey: AI_CONVERSATIONS_KEY });
      }
    },
    [queryClient, setMessages, setStreaming, upsertConversation],
  );

  const send = useCallback(
    async (conversationId: UUID | null, input: SendInput, effort: AiEffort): Promise<UUID> => {
      let id = conversationId;
      if (!id) {
        const conversation = await aiApi.createConversation();
        queryClient.setQueryData<AiMessagesResponse>(aiMessagesKey(conversation.id), { conversation, messages: [] });
        upsertConversation(conversation);
        onConversationCreated(conversation);
        id = conversation.id;
      }
      void runStream(id, input, effort);
      return id;
    },
    [onConversationCreated, queryClient, runStream, upsertConversation],
  );

  const stop = useCallback((conversationId: UUID) => controllers.current.get(conversationId)?.abort(), []);

  const retry = useCallback(
    (conversationId: UUID, effort: AiEffort) => {
      const data = queryClient.getQueryData<AiMessagesResponse>(aiMessagesKey(conversationId));
      const lastUser = data?.messages.filter((m): m is AiUserMessage => m.role === 'user').pop();
      if (lastUser) {
        void runStream(conversationId, { text: lastUser.text, files: lastUser.files, mappings: lastUser.mappings ?? [] }, effort);
      }
    },
    [queryClient, runStream],
  );

  const deleteConversation = useCallback(
    async (conversationId: UUID) => {
      controllers.current.get(conversationId)?.abort();
      await aiApi.deleteConversation(conversationId);
      queryClient.removeQueries({ queryKey: aiMessagesKey(conversationId) });
      queryClient.setQueryData<AiConversationHit[]>(AI_CONVERSATIONS_KEY, (list) =>
        list?.filter((c) => c.id !== conversationId),
      );
      void queryClient.invalidateQueries({ queryKey: AI_CONVERSATIONS_KEY });
    },
    [queryClient],
  );

  const applyFix = useCallback(
    async (conversationId: UUID, jobId: UUID, patches: AiRowPatch[]) => {
      const job = await aiApi.patchImportJob(jobId, patches);
      setMessages(conversationId, (data) => replaceJob(data, job));
      return job;
    },
    [setMessages],
  );

  const commitJob = useCallback(
    async (conversationId: UUID, job: AiImportJob) => {
      setMessages(conversationId, (data) => replaceJob(data, { ...job, status: 'committing' }));
      try {
        const committed = await aiApi.commitImportJob(job.id);
        setMessages(conversationId, (data) => replaceJob(data, committed));
        // A new format is saved as a template once uploaded.
        if (committed.template?.origin === 'auto') void queryClient.invalidateQueries({ queryKey: IMPORT_MAPPINGS_KEY });
        return committed;
      } catch (error) {
        // A refused or changed upload comes with the job as it is now; otherwise nothing changed.
        setMessages(conversationId, (data) => replaceJob(data, jobFromError(error) ?? job));
        throw error;
      }
    },
    [queryClient, setMessages],
  );

  const refreshJob = useCallback(
    async (conversationId: UUID, jobId: UUID) => {
      const job = await aiApi.getImportJob(jobId);
      setMessages(conversationId, (data) => replaceJob(data, job));
      void queryClient.invalidateQueries({ queryKey: IMPORT_MAPPINGS_KEY });
      return job;
    },
    [queryClient, setMessages],
  );

  const saveTemplate = useCallback(
    async (conversationId: UUID, job: AiImportJob, name: string) => {
      const mapping = await aiApi.saveImportMapping(job.id, name);
      await refreshJob(conversationId, job.id);
      return mapping;
    },
    [refreshJob],
  );

  const deleteTemplate = useCallback(
    async (conversationId: UUID, job: AiImportJob) => {
      if (!job.template) return;
      await aiApi.deleteImportMapping(job.template.id);
      await refreshJob(conversationId, job.id);
    },
    [refreshJob],
  );

  return {
    streamingIds,
    send,
    stop,
    retry,
    deleteConversation,
    applyFix,
    commitJob,
    saveTemplate,
    refreshJob,
    deleteTemplate,
  };
};
