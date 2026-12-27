import axios, { isAxiosError, type AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { saveAs } from 'file-saver';
import { mockAiApi } from '@/mocks/ai/mockApi';
import type {
  AiChatRequest,
  AiConversation,
  AiConversationHit,
  AiConversationListResponse,
  AiFileRef,
  AiImportJob,
  AiImportMapping,
  AiImportMappingListResponse,
  AiMessagesResponse,
  AiRowPatch,
  AiStreamEvent,
  AiUsage,
  ImportKind,
  UUID,
} from '@/types';
import { parseAiStreamEvent } from '@/utils/aiStream';
import { createSseParser } from '@/utils/sse';

/** Everything the AI Assistant page needs from the AI service (`/ai/v1`). */
export interface AiApi {
  /** All conversations of the signed-in user, newest first; with `q`, only those matching it. */
  listConversations: (q?: string) => Promise<AiConversationHit[]>;
  createConversation: () => Promise<AiConversation>;
  deleteConversation: (id: UUID) => Promise<void>;
  getMessages: (id: UUID) => Promise<AiMessagesResponse>;
  /** Sends a message and calls `onEvent` for every SSE event until the answer ends. */
  streamChat: (id: UUID, body: AiChatRequest, options: StreamOptions) => Promise<void>;
  uploadFile: (file: File) => Promise<AiFileRef>;
  downloadFile: (file: AiFileRef) => Promise<void>;
  /** An import job as it is now (after its template was renamed or deleted, say). */
  getImportJob: (jobId: UUID) => Promise<AiImportJob>;
  /** Corrects cells of an import job and validates it again. */
  patchImportJob: (jobId: UUID, patches: AiRowPatch[]) => Promise<AiImportJob>;
  /** Uploads a validated job to the backend import endpoint (only on the user's confirmation). */
  commitImportJob: (jobId: UUID) => Promise<AiImportJob>;
  /** Every saved Template Mapping, most recently used first. */
  listImportMappings: () => Promise<AiImportMapping[]>;
  /**
   * Maps a sample file to `kind` outside any conversation (Upload on the Template
   * Mapping page). The result is a job to review; nothing is saved yet.
   */
  mapSampleFile: (file: File, kind: ImportKind, signal: AbortSignal) => Promise<AiImportJob>;
  /** Saves how a job (from a chat card or a sample upload) was mapped, under a unique name. */
  saveImportMapping: (jobId: UUID, name: string) => Promise<AiImportMapping>;
  renameImportMapping: (id: UUID, name: string) => Promise<AiImportMapping>;
  deleteImportMapping: (id: UUID) => Promise<void>;
  /** The signed-in user's token use of the last 30 days and the daily quota (profile page). */
  getUsage: () => Promise<AiUsage>;
}

export interface StreamOptions {
  signal: AbortSignal;
  onEvent: (event: AiStreamEvent) => void;
}

const AI_BASE_URL: string = (import.meta.env.VITE_AI_BASE_URL as string | undefined) || '/ai/v1';
const AI_MOCK_FLAG = import.meta.env.VITE_AI_MOCK as string | undefined;

/**
 * `VITE_AI_MOCK=true` always uses the in-browser mock, `false` always uses the
 * service; unset means mock in `npm run dev` and the service in a build.
 */
export const AI_USES_MOCK: boolean = AI_MOCK_FLAG === undefined || AI_MOCK_FLAG === ''
  ? import.meta.env.DEV
  : AI_MOCK_FLAG === 'true';

const readToken = (): string | null => localStorage.getItem('token');

const redirectToLogin = () => {
  if (window.location.pathname.includes('/login')) return;
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  window.location.href = '/login';
};

const aiHttp = axios.create({ baseURL: AI_BASE_URL });

aiHttp.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = readToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

aiHttp.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401) redirectToLogin();
    return Promise.reject(error);
  },
);

/**
 * The job as it is now, when an upload was refused (422), stopped because the check
 * changed (409) or got no answer (504): the service sends it with the error.
 */
export const jobFromError = (error: unknown): AiImportJob | null => {
  if (!isAxiosError<{ error?: string; job?: AiImportJob }>(error)) return null;
  return error.response?.data?.job ?? null;
};

const errorFromResponse = async (response: Response): Promise<Error> => {
  try {
    const body: unknown = await response.json();
    if (typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string') {
      return new Error(body.error);
    }
  } catch {
    // Not JSON: fall through to the generic message.
  }
  return new Error(`Layanan AI menolak permintaan (${response.status}).`);
};

const httpAiApi: AiApi = {
  listConversations: async (q) => {
    const res = await aiHttp.get<AiConversationListResponse>('/conversations', { params: q ? { q } : undefined });
    return res.data.conversations;
  },
  createConversation: async () => (await aiHttp.post<AiConversation>('/conversations', {})).data,
  deleteConversation: async (id) => {
    await aiHttp.delete(`/conversations/${id}`);
  },
  getMessages: async (id) => (await aiHttp.get<AiMessagesResponse>(`/conversations/${id}/messages`)).data,
  streamChat: async (id, body, { signal, onEvent }) => {
    const token = readToken();
    const response = await fetch(`${AI_BASE_URL}/conversations/${id}/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
      signal,
    });
    if (response.status === 401) {
      redirectToLogin();
      throw new Error('Sesi berakhir. Silakan masuk lagi.');
    }
    if (!response.ok) throw await errorFromResponse(response);
    if (!response.body) throw new Error('Layanan AI tidak mengirim jawaban.');

    const parser = createSseParser((message) => {
      const event = parseAiStreamEvent(message.event, message.data);
      if (event) onEvent(event);
    });
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parser.feed(value);
    }
    parser.flush();
  },
  uploadFile: async (file) => {
    const form = new FormData();
    form.append('file', file);
    return (await aiHttp.post<AiFileRef>('/files', form)).data;
  },
  downloadFile: async (file) => {
    const res = await aiHttp.get<Blob>(`/files/${file.id}/download`, { responseType: 'blob' });
    saveAs(res.data, file.filename);
  },
  getImportJob: async (jobId) => (await aiHttp.get<AiImportJob>(`/import-jobs/${jobId}`)).data,
  patchImportJob: async (jobId, patches) =>
    (await aiHttp.patch<AiImportJob>(`/import-jobs/${jobId}/rows`, { patches })).data,
  commitImportJob: async (jobId) => (await aiHttp.post<AiImportJob>(`/import-jobs/${jobId}/commit`)).data,
  listImportMappings: async () => (await aiHttp.get<AiImportMappingListResponse>('/import-mappings')).data.mappings,
  mapSampleFile: async (file, kind, signal) => {
    const form = new FormData();
    form.append('file', file);
    form.append('kind', kind);
    return (await aiHttp.post<AiImportJob>('/import-mappings/upload', form, { signal })).data;
  },
  saveImportMapping: async (jobId, name) =>
    (await aiHttp.post<AiImportMapping>('/import-mappings', { job_id: jobId, name })).data,
  renameImportMapping: async (id, name) => (await aiHttp.patch<AiImportMapping>(`/import-mappings/${id}`, { name })).data,
  deleteImportMapping: async (id) => {
    await aiHttp.delete(`/import-mappings/${id}`);
  },
  getUsage: async () => (await aiHttp.get<AiUsage>('/me/usage')).data,
};

export const aiApi: AiApi = AI_USES_MOCK ? mockAiApi : httpAiApi;
