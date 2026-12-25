/*
 * In-browser stand-in for the AI service (`gatra-budget-ai`), used while the
 * service is being built (VITE_AI_MOCK, see src/api/ai.ts). It keeps its data
 * per user in localStorage, streams scripted answers with timers, and writes
 * nothing to the Gatra Budget backend: "Upload ke Sistem" only pretends.
 */
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import type { AiApi } from '@/api/ai';
import type {
  AiAssistantMessage,
  AiConversation,
  AiConversationHit,
  AiFileRef,
  AiImportJob,
  AiMessage,
  AiRowPatch,
  AiStreamEvent,
  AiUserMessage,
} from '@/types';
import { validateAiFile } from '@/utils/aiAssistant';
import { applyStreamEvent, CONNECTION_LOST_MESSAGE, failMessage, stopMessage } from '@/utils/aiStream';
import { importTemplateColumns } from '@/utils/excelImport';
import {
  answerBeforeError,
  answerBudgetAdmin,
  answerBudgetForbidden,
  answerDecemberReceipts,
  answerDemoHelp,
  answerMonthlySummary,
  answerOperationalComparison,
  answerUnpaidInvoices,
  conversionIntro,
  conversionOutro,
  ICON_MAPPING,
  iconTemplateRows,
  INVOICE_PREVIEW,
  patchIntro,
  type ScriptPart,
  type TemplateRow,
  validateRows,
} from './fixtures';

interface MockFile {
  ref: AiFileRef;
  sheets: string[];
  /** Set for a generated template: the job whose rows it holds. */
  job_id: string | null;
}

interface MockJob {
  job: AiImportJob;
  rows: TemplateRow[];
  conversation_id: string;
}

interface MockDb {
  conversations: AiConversation[];
  messages: Record<string, AiMessage[]>;
  jobs: Record<string, MockJob>;
  files: Record<string, MockFile>;
}

interface MockUser {
  id: string;
  role: string;
  name: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Reads the user from the JWT payload, as the AI service will (claims user_id, role). */
const currentUser = (): MockUser => {
  const user: MockUser = { id: 'anonymous', role: 'user', name: 'Anda' };
  const token = localStorage.getItem('token');
  const payload = token?.split('.')[1];
  if (payload) {
    try {
      const claims: unknown = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
      if (isRecord(claims)) {
        if (typeof claims.user_id === 'string') user.id = claims.user_id;
        if (typeof claims.role === 'string') user.role = claims.role;
      }
    } catch {
      // A malformed token: keep the anonymous user.
    }
  }
  try {
    const stored: unknown = JSON.parse(localStorage.getItem('user') ?? 'null');
    if (isRecord(stored) && typeof stored.full_name === 'string' && stored.full_name) user.name = stored.full_name;
  } catch {
    // Ignore: the name is only shown as "diupload oleh".
  }
  return user;
};

const storageKey = (user: MockUser) => `ai-assistant-mock:v1:${user.id}`;

let cache: { key: string; db: MockDb } | null = null;

const load = (): { db: MockDb; user: MockUser } => {
  const user = currentUser();
  const key = storageKey(user);
  if (cache?.key === key) return { db: cache.db, user };
  let db: MockDb | null = null;
  try {
    const raw = localStorage.getItem(key);
    if (raw) db = JSON.parse(raw) as MockDb;
  } catch {
    db = null;
  }
  if (!db) {
    db = seed(user);
    localStorage.setItem(key, JSON.stringify(db));
  }
  cache = { key, db };
  return { db, user };
};

const save = () => {
  if (cache) localStorage.setItem(cache.key, JSON.stringify(cache.db));
};

const clone = <T>(value: T): T => structuredClone(value);

const uuid = () => crypto.randomUUID();

const abortError = () => new DOMException('Jawaban dihentikan.', 'AbortError');

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError());
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });

const findConversation = (db: MockDb, id: string): AiConversation => {
  const conversation = db.conversations.find((c) => c.id === id);
  if (!conversation) throw new Error('Percakapan tidak ditemukan.');
  return conversation;
};

/** Recomputes a conversation's counters from its messages. */
const touch = (db: MockDb, conversation: AiConversation) => {
  const messages = db.messages[conversation.id] ?? [];
  const last = messages[messages.length - 1];
  conversation.message_count = messages.length;
  conversation.last_message_at = last?.created_at ?? null;
  conversation.updated_at = new Date().toISOString();
  const firstFile = messages.find((m): m is AiUserMessage => m.role === 'user' && m.files.length > 0);
  conversation.source_filename = firstFile?.files[0]?.filename ?? null;
};

const basename = (filename: string) => filename.replace(/\.[^.]+$/, '');

const titleFor = (text: string, files: AiFileRef[]): string => {
  if (files[0]) return `Konversi ${basename(files[0].filename)}`;
  const line = text.trim().split('\n')[0] ?? '';
  return line.length > 48 ? `${line.slice(0, 47).trimEnd()}…` : line || 'Percakapan baru';
};

// --- Import jobs ------------------------------------------------------------

const createJob = (db: MockDb, conversationId: string, source: AiFileRef, sheet: string): AiImportJob => {
  const rows = iconTemplateRows();
  const output: AiFileRef = {
    id: uuid(),
    kind: 'output',
    filename: `Template-Import-Invoice-${basename(source.filename)}.xlsx`,
    size_bytes: 9 * 1024,
    sheet_count: 1,
  };
  const job: AiImportJob = {
    id: uuid(),
    kind: 'invoices',
    status: 'validated',
    source_filename: source.filename,
    sheet,
    total_rows: rows.length,
    mapping: ICON_MAPPING,
    preview_columns: INVOICE_PREVIEW,
    applied_fixes: [],
    output_file: output,
    result: null,
    errors: [],
    ...validateRows(rows),
  };
  db.jobs[job.id] = { job, rows, conversation_id: conversationId };
  db.files[output.id] = { ref: output, sheets: ['Data'], job_id: job.id };
  return job;
};

/** Writes the newest state of a job into every stored proposal of it. */
const syncJob = (db: MockDb, mockJob: MockJob) => {
  const messages = db.messages[mockJob.conversation_id] ?? [];
  db.messages[mockJob.conversation_id] = messages.map((message) =>
    message.role === 'assistant'
      ? {
          ...message,
          parts: message.parts.map((part) =>
            part.type === 'import_proposal' && part.job.id === mockJob.job.id ? { ...part, job: mockJob.job } : part,
          ),
        }
      : message,
  );
};

const describePatches = (patches: AiRowPatch[]): AiImportJob['applied_fixes'] => {
  const byRow = new Map<number, AiRowPatch[]>();
  patches.forEach((patch) => byRow.set(patch.row, [...(byRow.get(patch.row) ?? []), patch]));
  return [...byRow.entries()].map(([row, list]) => ({
    row,
    description: list.map((p) => `${p.field} → ${p.value === '' ? 'dikosongkan' : p.value}`).join(', '),
  }));
};

const applyPatches = (mockJob: MockJob, patches: AiRowPatch[]): AiImportJob => {
  if (mockJob.job.status === 'committed') throw new Error('Job ini sudah diupload, jadi tidak bisa diubah lagi.');
  patches.forEach((patch) => {
    const row = mockJob.rows.find((r) => r.row === patch.row);
    if (!row) throw new Error(`Baris ${patch.row} tidak ada di file ini.`);
    row[patch.field] = patch.value;
  });
  mockJob.job = {
    ...mockJob.job,
    ...validateRows(mockJob.rows),
    applied_fixes: [...mockJob.job.applied_fixes, ...describePatches(patches)],
    status: 'validated',
    errors: [],
  };
  return mockJob.job;
};

const pendingJob = (db: MockDb, conversationId: string): MockJob | null =>
  Object.values(db.jobs).find(
    (j) => j.conversation_id === conversationId && j.job.status === 'validated' && j.job.issues.length > 0,
  ) ?? null;

// --- Scripted answers -------------------------------------------------------

interface Plan {
  parts: ScriptPart[];
  /** Stream an error event after the parts (the "connection lost" case). */
  error?: string;
}

const planAnswer = (db: MockDb, user: MockUser, conversationId: string, message: AiUserMessage): Plan => {
  const lower = message.text.toLowerCase();
  const previous = (db.messages[conversationId] ?? [])
    .filter((m): m is AiAssistantMessage => m.role === 'assistant' && m.status !== 'streaming')
    .pop();

  const source = message.files[0];
  if (source) {
    const sheet = db.files[source.id]?.sheets[0] ?? 'Rekap';
    const job = createJob(db, conversationId, source, sheet);
    return {
      parts: [
        ...conversionIntro(sheet, job.total_rows),
        { type: 'import_proposal', job, show_mapping: true },
        ...conversionOutro(job.issues.map((i) => i.row)),
        {
          type: 'text',
          text: '\n\n*Mode demo: isi file Anda belum dibaca. Baris di atas adalah contoh dari rekap tagihan ICON.*',
        },
      ],
    };
  }

  if (/simulasi error|\berror\b|gagal/.test(lower) && previous?.status !== 'error') {
    return { parts: answerBeforeError(), error: CONNECTION_LOST_MESSAGE };
  }

  const pending = pendingJob(db, conversationId);
  if (pending && /baris|perbaik|pakai|ganti|jadikan|benarkan|setuju|\bok\b|\bya\b/.test(lower)) {
    const patches = pending.job.issues.flatMap((issue) => issue.fix?.patches ?? []);
    const fixedRows = pending.job.issues.length;
    const job = applyPatches(pending, patches);
    syncJob(db, pending);
    const fixes = job.applied_fixes.map((fix) => `- **Baris ${fix.row}** · ${fix.description}`).join('\n');
    return {
      parts: [
        ...patchIntro(fixedRows),
        {
          type: 'text',
          text:
            `Sudah saya perbaiki:\n\n${fixes}\n\n` +
            `Semua ${job.total_rows} baris sekarang lolos cek ke sistem: ` +
            `${job.dry_run?.created ?? 0} invoice baru dan ${job.dry_run?.updated ?? 0} diperbarui.`,
        },
        { type: 'import_proposal', job, show_mapping: false },
      ],
    };
  }

  if (/margin|sisa anggaran|serapan|\bfee\b/.test(lower)) {
    return { parts: user.role === 'admin' ? answerBudgetAdmin() : answerBudgetForbidden() };
  }
  if (/belum dibayar|submit|belum lunas|outstanding|piutang/.test(lower)) return { parts: answerUnpaidInvoices() };
  if (/operasional/.test(lower)) return { parts: answerOperationalComparison() };
  if (/desember 2025/.test(lower) && /penerimaan|diterima|dibayar/.test(lower)) return { parts: answerDecemberReceipts() };
  if (/januari|tagihan|pengeluaran|penerimaan|ringkasan|arus kas/.test(lower)) return { parts: answerMonthlySummary() };
  return { parts: answerDemoHelp() };
};

/** Streams the parts of a plan as SSE-shaped events, with pauses like a real answer. */
const playParts = async (parts: ScriptPart[], emit: (event: AiStreamEvent) => void, signal: AbortSignal) => {
  for (const part of parts) {
    switch (part.type) {
      case 'tool': {
        const id = `${part.id}-${uuid().slice(0, 8)}`;
        emit({ event: 'tool_start', id, name: part.name, label: part.label });
        await sleep(650, signal);
        emit({ event: 'tool_end', id, status: part.status, label: part.label });
        break;
      }
      case 'text': {
        const chunks = part.text.match(/\S+\s*|\s+/g) ?? [];
        for (let i = 0; i < chunks.length; i += 3) {
          await sleep(40, signal);
          emit({ event: 'text_delta', text: chunks.slice(i, i + 3).join('') });
        }
        break;
      }
      case 'table':
        await sleep(250, signal);
        emit({ event: 'table', table: part.table });
        break;
      case 'import_proposal':
        await sleep(300, signal);
        emit({ event: 'import_proposal', job: part.job, show_mapping: part.show_mapping });
        break;
      case 'notice':
        break;
    }
  }
};

// --- Seed -------------------------------------------------------------------

const seed = (user: MockUser): MockDb => {
  const db: MockDb = { conversations: [], messages: {}, jobs: {}, files: {} };
  const now = Date.now();

  const at = (daysAgo: number, hours: number, minutes: number, seconds = 0): string => {
    const date = new Date(now);
    date.setDate(date.getDate() - daysAgo);
    date.setHours(hours, minutes, seconds, 0);
    // Seeds "today" must not lie in the future when the page is opened early in the morning.
    return new Date(Math.min(date.getTime(), now - (60 - minutes) * 60_000)).toISOString();
  };

  const add = (title: string, asked: string, question: string, answer: (conversationId: string) => ScriptPart[], files: AiFileRef[] = []) => {
    const id = uuid();
    const answeredAt = new Date(new Date(asked).getTime() + 25_000).toISOString();
    db.messages[id] = [
      { id: uuid(), role: 'user', created_at: asked, text: question, files },
      { id: uuid(), role: 'assistant', created_at: answeredAt, parts: answer(id), status: 'complete' },
    ];
    const conversation: AiConversation = {
      id,
      title,
      created_at: asked,
      updated_at: answeredAt,
      last_message_at: answeredAt,
      message_count: 0,
      source_filename: null,
    };
    touch(db, conversation);
    conversation.updated_at = answeredAt;
    db.conversations.push(conversation);
  };

  const source: AiFileRef = {
    id: uuid(),
    kind: 'source',
    filename: 'Rekap Tagihan ICON 2026.xlsx',
    size_bytes: 48 * 1024,
    sheet_count: 3,
  };
  db.files[source.id] = { ref: source, sheets: ['Rekap', 'Ringkasan', 'Catatan'], job_id: null };

  add(
    'Konversi Rekap Tagihan ICON Q1',
    at(0, 9, 46),
    'Ubah rekap tagihan klien ini ke Template Invoice, lalu cek datanya.',
    (conversationId) => {
      const job = createJob(db, conversationId, source, 'Rekap');
      return [
        ...conversionIntro('Rekap', job.total_rows),
        { type: 'import_proposal', job, show_mapping: true },
        ...conversionOutro(job.issues.map((i) => i.row)),
      ];
    },
    [source],
  );
  add('Total tagihan & pengeluaran Jan 2026', at(0, 9, 41), 'Berapa total tagihan dan pengeluaran bulan Januari 2026?', answerMonthlySummary);
  add('Invoice belum dibayar per proyek', at(1, 16, 20), 'Invoice mana saja yang masih Submit? Kelompokkan per proyek.', answerUnpaidInvoices);
  add('Penerimaan Desember 2025', at(5, 10, 2), 'Berapa penerimaan bulan Desember 2025 dan dari invoice apa saja?', answerDecemberReceipts);
  add('Beban operasional terbesar 2025', at(8, 14, 15), 'Bandingkan beban operasional 2025 dan 2026 per jenis beban.', answerOperationalComparison);
  if (user.role === 'admin') {
    add('Sisa anggaran proyek EOS Sumut', at(12, 11, 30), 'Berapa sisa anggaran dan margin proyek EOS Sumut?', answerBudgetAdmin);
  } else {
    add('Margin proyek EOS Sumut', at(12, 11, 30), 'Berapa margin proyek EOS Sumut?', answerBudgetForbidden);
  }
  return db;
};

// --- Search -------------------------------------------------------------------

const plain = (markdown: string) => markdown.replace(/[*_`#>]/g, '').replace(/\s+/g, ' ').trim();

const messageText = (message: AiMessage): string =>
  message.role === 'user'
    ? message.text
    : message.parts.map((part) => (part.type === 'text' ? plain(part.text) : part.type === 'table' ? part.table.title : '')).join(' ');

const snippetAround = (text: string, q: string): string | null => {
  const index = text.toLowerCase().indexOf(q);
  if (index === -1) return null;
  const start = Math.max(0, index - 40);
  const end = Math.min(text.length, index + q.length + 70);
  return `${start > 0 ? '…' : ''}${text.slice(start, end).trim()}${end < text.length ? '…' : ''}`;
};

const search = (db: MockDb, query: string): AiConversationHit[] => {
  const q = query.trim().toLowerCase();
  const sorted = [...db.conversations].sort((a, b) =>
    (b.last_message_at ?? b.created_at).localeCompare(a.last_message_at ?? a.created_at),
  );
  if (!q) return sorted.map((c) => ({ ...clone(c), snippet: null }));
  return sorted.flatMap((conversation) => {
    const texts = (db.messages[conversation.id] ?? []).map(messageText);
    const snippet = texts.map((t) => snippetAround(t, q)).find((s): s is string => s !== null) ?? null;
    if (!snippet && !conversation.title.toLowerCase().includes(q)) return [];
    return [{ ...clone(conversation), snippet }];
  });
};

// --- API --------------------------------------------------------------------

const readSheets = async (file: File): Promise<string[]> => {
  const ext = file.name.split('.').pop()?.toLowerCase();
  if (ext === 'csv') return ['Sheet1'];
  if (ext !== 'xlsx') return [];
  try {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await file.arrayBuffer());
    return workbook.worksheets.map((sheet) => sheet.name);
  } catch {
    throw new Error('File tidak bisa dibaca. Pastikan file .xlsx tidak rusak atau terkunci password.');
  }
};

const writeTemplate = async (mockJob: MockJob, filename: string) => {
  const columns = importTemplateColumns(mockJob.job.kind);
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Data');
  sheet.columns = columns.map((col) => ({ header: col.key, key: col.key, width: col.width }));
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  columns.forEach((col, i) => {
    // Keep "2026-03" and "2026-02-07" as text: the import dialog reads them as written.
    if (col.type === 'date' || col.key === 'periode_tagihan') sheet.getColumn(i + 1).numFmt = '@';
  });
  mockJob.rows.forEach((row) => {
    sheet.addRow(Object.fromEntries(columns.map((col) => [col.key, row[col.key] ?? ''])));
  });
  const buffer = await workbook.xlsx.writeBuffer();
  saveAs(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), filename);
};

export const mockAiApi: AiApi = {
  listConversations: async (q) => {
    await sleep(q ? 220 : 160);
    return search(load().db, q ?? '');
  },

  createConversation: async () => {
    await sleep(120);
    const { db } = load();
    const created = new Date().toISOString();
    const conversation: AiConversation = {
      id: uuid(),
      title: 'Percakapan baru',
      created_at: created,
      updated_at: created,
      last_message_at: null,
      message_count: 0,
      source_filename: null,
    };
    db.conversations.push(conversation);
    db.messages[conversation.id] = [];
    save();
    return clone(conversation);
  },

  deleteConversation: async (id) => {
    await sleep(250);
    const { db } = load();
    findConversation(db, id);
    db.conversations = db.conversations.filter((c) => c.id !== id);
    delete db.messages[id];
    Object.entries(db.jobs).forEach(([jobId, job]) => {
      if (job.conversation_id !== id) return;
      if (job.job.output_file) delete db.files[job.job.output_file.id];
      delete db.jobs[jobId];
    });
    save();
  },

  getMessages: async (id) => {
    await sleep(260);
    const { db } = load();
    const conversation = findConversation(db, id);
    return clone({ conversation, messages: db.messages[id] ?? [] });
  },

  streamChat: async (id, body, { signal, onEvent }) => {
    await sleep(150, signal);
    const { db, user } = load();
    const conversation = findConversation(db, id);
    const messages = (db.messages[id] ??= []);
    const files = body.file_ids.map((fileId) => db.files[fileId]?.ref).filter((f): f is AiFileRef => !!f);

    const userMessage: AiUserMessage = { id: uuid(), role: 'user', created_at: new Date().toISOString(), text: body.message, files };
    let assistant: AiAssistantMessage = {
      id: uuid(),
      role: 'assistant',
      created_at: new Date().toISOString(),
      parts: [],
      status: 'streaming',
    };
    if (messages.length === 0) conversation.title = titleFor(body.message, files);
    const plan = planAnswer(db, user, id, userMessage);
    messages.push(userMessage, assistant);
    touch(db, conversation);
    save();

    const store = () => {
      db.messages[id] = (db.messages[id] ?? []).map((m) => (m.id === assistant.id ? assistant : m));
      save();
    };
    const emit = (event: AiStreamEvent) => {
      assistant = applyStreamEvent(assistant, event);
      store();
      onEvent(event);
    };

    onEvent({ event: 'meta', conversation: clone(conversation), user_message: clone(userMessage), assistant_message_id: assistant.id });
    try {
      await playParts(plan.parts, emit, signal);
      if (plan.error) {
        await sleep(500, signal);
        emit({ event: 'error', message: plan.error, retryable: true });
        return;
      }
      emit({ event: 'usage', input_tokens: 2400, output_tokens: 380 });
      emit({ event: 'done', stop_reason: 'end_turn' });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        assistant = stopMessage(assistant);
      } else {
        assistant = failMessage(assistant, CONNECTION_LOST_MESSAGE, true);
      }
      store();
      throw error;
    }
  },

  uploadFile: async (file) => {
    const problem = validateAiFile(file);
    if (problem) throw new Error(problem);
    const sheets = await readSheets(file);
    await sleep(500);
    const { db } = load();
    const ref: AiFileRef = {
      id: uuid(),
      kind: 'source',
      filename: file.name,
      size_bytes: file.size,
      sheet_count: sheets.length || null,
    };
    db.files[ref.id] = { ref, sheets, job_id: null };
    save();
    return clone(ref);
  },

  downloadFile: async (file) => {
    const { db } = load();
    const stored = db.files[file.id];
    const mockJob = stored?.job_id ? db.jobs[stored.job_id] : undefined;
    if (!mockJob) throw new Error('Mode demo hanya bisa mengunduh file hasil konversi.');
    await writeTemplate(mockJob, file.filename);
  },

  patchImportJob: async (jobId, patches) => {
    await sleep(550);
    const { db } = load();
    const mockJob = db.jobs[jobId];
    if (!mockJob) throw new Error('Hasil mapping tidak ditemukan.');
    const job = applyPatches(mockJob, patches);
    syncJob(db, mockJob);
    save();
    return clone(job);
  },

  commitImportJob: async (jobId) => {
    const { db, user } = load();
    const mockJob = db.jobs[jobId];
    if (!mockJob) throw new Error('Hasil mapping tidak ditemukan.');
    if (mockJob.job.status === 'committed') throw new Error('Job ini sudah diupload.');
    if (mockJob.job.issues.length > 0) throw new Error('Masih ada baris yang perlu diperbaiki.');
    await sleep(1200);
    mockJob.job = {
      ...mockJob.job,
      status: 'committed',
      result: {
        created: mockJob.job.dry_run?.created ?? 0,
        updated: mockJob.job.dry_run?.updated ?? 0,
        committed_at: new Date().toISOString(),
        committed_by: user.name,
      },
    };
    syncJob(db, mockJob);
    save();
    return clone(mockJob.job);
  },
};
