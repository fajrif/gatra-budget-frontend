import type { ISODateString, UUID } from './common';
import type { ImportKind, ImportRowError } from './import';

/*
 * Contract of the AI service (`gatra-budget-ai`, base `/ai/v1`). The frontend
 * currently runs against a mock of it (`src/mocks/ai/`); these types are the
 * shapes both the mock and the real service return.
 */

/** One conversation, as listed by `GET /ai/v1/conversations`. */
export interface AiConversation {
  id: UUID;
  title: string;
  created_at: ISODateString;
  updated_at: ISODateString;
  last_message_at: ISODateString | null;
  /** User and assistant messages together. */
  message_count: number;
  /** Name of the first Excel file attached in the conversation, if any. */
  source_filename: string | null;
}

/** A result of `GET /ai/v1/conversations?q=`: the conversation plus the text around the first match. */
export interface AiConversationHit extends AiConversation {
  snippet: string | null;
}

export interface AiConversationListResponse {
  conversations: AiConversationHit[];
}

/** A stored file: an uploaded source or a generated template. */
export interface AiFileRef {
  id: UUID;
  kind: 'source' | 'output';
  filename: string;
  size_bytes: number;
  sheet_count: number | null;
}

export type AiToolStatus = 'running' | 'done' | 'error' | 'forbidden';

export type AiColumnType = 'text' | 'currency' | 'number' | 'percent' | 'date' | 'month';

/** How deeply the model thinks before answering (`output_config.effort`). */
export type AiEffort = 'low' | 'medium' | 'high' | 'xhigh' | 'max';

export interface AiTableColumn {
  key: string;
  label: string;
  type: AiColumnType;
  /** Key of a second, smaller line under the value (e.g. No SP2K under the project name). */
  sub_key?: string;
}

export type AiCellValue = string | number | null;

export type AiTableRow = Record<string, AiCellValue>;

/** A table the server built from real data (the model never copies the numbers). */
export interface AiTable {
  id: string;
  title: string;
  columns: AiTableColumn[];
  rows: AiTableRow[];
  total_row: AiTableRow | null;
  /** Rows in the full dataset; `rows` may hold fewer. */
  row_count: number;
}

/** How one template column is filled: from a source column or a constant. */
export interface AiMappingField {
  source: string | null;
  target: string;
  note: string | null;
}

export interface AiRowPatch {
  row: number;
  field: string;
  value: string;
}

/** A one-click correction the server proposes for an issue. */
export interface AiImportFix {
  label: string;
  patches: AiRowPatch[];
}

export interface AiImportIssue {
  row: number;
  field: string;
  message: string;
  fix: AiImportFix | null;
}

export interface AiAppliedFix {
  row: number;
  description: string;
}

export type AiImportJobStatus = 'validated' | 'committing' | 'committed' | 'failed';

/** A saved Template Mapping, as a message or a job refers to it. */
export interface AiMappingRef {
  id: UUID;
  name: string;
}

/**
 * The Template Mapping a job was mapped with (`used`), saved as from the card
 * (`saved`), or saved as on its own after the upload (`auto`).
 */
export interface AiTemplateRef extends AiMappingRef {
  /** Columns of the file that differ from the template (only for `used`). */
  differences: string[];
  origin: 'used' | 'saved' | 'auto';
  /** Values the template gives every row, by template key (e.g. metode_pembayaran → Kontrak). */
  constants: Record<string, string>;
}

/**
 * A source-file layout saved as a Template Mapping (`/ai/v1/import-mappings`):
 * how the columns of one recurring Excel format fill an import template. Shared
 * by every user; only column names and mapping rules are kept, never cell values.
 */
export interface AiImportMapping extends AiMappingRef {
  kind: ImportKind;
  /** The file, sheet and header row it was saved from. */
  source_filename: string;
  sheet: string;
  header_row: number;
  /** Column names of the source header row. */
  headers: string[];
  fields: AiMappingField[];
  created_by: string;
  created_at: ISODateString;
  use_count: number;
  last_used_at: ISODateString | null;
  /** The signed-in user made it or is an admin, so may rename and delete it. */
  can_manage: boolean;
}

export interface AiImportMappingListResponse {
  mappings: AiImportMapping[];
}

/** An Excel file mapped to an import template, validated, waiting for download or upload. */
export interface AiImportJob {
  id: UUID;
  kind: ImportKind;
  status: AiImportJobStatus;
  source_filename: string;
  sheet: string;
  total_rows: number;
  mapping: AiMappingField[];
  preview_columns: AiTableColumn[];
  /** The first rows of the mapped data; `row` is the row number in the user's source sheet. */
  preview_rows: AiTableRow[];
  /** The first issues (at most 50); `issue_count` says how many there are in all. */
  issues: AiImportIssue[];
  issue_count: number;
  /** Rows with at least one issue, all of them (not only those in `issues`). */
  issue_rows: number;
  applied_fixes: AiAppliedFix[];
  /** Result of the backend `?dry_run=true` check for the rows without issues. */
  dry_run: { created: number; updated: number; updated_keys: string[] } | null;
  /** Sum of the amount column (nilai / jumlah), when the template has one. */
  total_amount: number | null;
  output_file: AiFileRef | null;
  result: {
    created: number;
    updated: number;
    committed_at: ISODateString;
    committed_by: string;
  } | null;
  /** Backend rejection (422) when the upload failed. */
  errors: ImportRowError[];
  /** The Template Mapping the rows were mapped with, or that this mapping was saved as. */
  template?: AiTemplateRef | null;
  /**
   * "Simpan sebagai template" may be offered: every row passed and the job is
   * not a template already (absent on jobs stored before it existed).
   */
  can_save_template?: boolean;
}

export type AiPart =
  | { type: 'text'; text: string }
  | { type: 'tool'; id: string; name: string; label: string; status: AiToolStatus }
  | { type: 'table'; table: AiTable }
  | { type: 'import_proposal'; job: AiImportJob; show_mapping: boolean }
  | { type: 'notice'; tone: 'error' | 'info'; title: string; message: string; retryable: boolean };

export interface AiUserMessage {
  id: string;
  role: 'user';
  created_at: ISODateString;
  text: string;
  files: AiFileRef[];
  /** Template Mappings mentioned in the text as `@"name"` (absent on older messages). */
  mappings?: AiMappingRef[];
}

export type AiAssistantStatus = 'streaming' | 'complete' | 'stopped' | 'error';

export interface AiAssistantMessage {
  id: string;
  role: 'assistant';
  created_at: ISODateString;
  parts: AiPart[];
  status: AiAssistantStatus;
}

export type AiMessage = AiUserMessage | AiAssistantMessage;

/** `GET /ai/v1/conversations/{id}/messages` */
export interface AiMessagesResponse {
  conversation: AiConversation;
  messages: AiMessage[];
}

/** Body of `POST /ai/v1/conversations/{id}/chat`. */
export interface AiChatRequest {
  message: string;
  file_ids: UUID[];
  /** Omitted: the service default (`LLM_EFFORT`, low). */
  effort?: AiEffort;
  /** Template Mappings mentioned with `@`: the service maps the file with them instead of guessing. */
  mapping_ids?: UUID[];
}


/** Events of the chat SSE stream (`event:` name plus the JSON `data:`). */
export type AiStreamEvent =
  | { event: 'meta'; conversation: AiConversation; user_message: AiUserMessage; assistant_message_id: string }
  | { event: 'tool_start'; id: string; name: string; label: string }
  | { event: 'tool_end'; id: string; status: AiToolStatus; label: string }
  | { event: 'text_delta'; text: string }
  | { event: 'table'; table: AiTable }
  | { event: 'import_proposal'; job: AiImportJob; show_mapping: boolean }
  | { event: 'usage'; input_tokens: number; output_tokens: number }
  | { event: 'done'; stop_reason: string }
  | { event: 'error'; message: string; retryable: boolean };

export type AiStreamEventName = AiStreamEvent['event'];

/** One day (WIB) of the signed-in user's AI use. */
export interface AiUsageDay {
  /** YYYY-MM-DD. */
  day: string;
  /** Model responses; one chat message can take several (one per tool round). */
  requests: number;
  /** What the daily quota counts: input + cache writes + output. */
  counted_tokens: number;
  input_tokens: number;
  cache_creation_input_tokens: number;
  /** Read again from the cache: recorded, not counted. */
  cache_read_input_tokens: number;
  output_tokens: number;
}

/** The signed-in user's AI use and quota (`GET /ai/v1/me/usage`), shown on the profile page. */
export interface AiUsage {
  /** YYYY-MM-DD in WIB. */
  today: string;
  /** Tokens per day; 0 means no limit. */
  daily_limit: number;
  used_today: number;
  /** The next 00.00 WIB, when the quota starts again. */
  resets_at: ISODateString;
  /** The last 30 days with any use, newest first. */
  days: AiUsageDay[];
  /** Conversations unused this long are deleted. */
  chat_retention_days: number;
  /** Uploaded and converted files can be used and downloaded this long. */
  file_ttl_days: number;
}
