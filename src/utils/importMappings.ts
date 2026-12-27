import type { AiImportMapping, AiMappingRef, UUID } from '@/types';

/*
 * Template Mappings in the chat: a message names one as `@"Rekap Tagihan Invoice - Ver.1"`,
 * and the service maps the attached file with it instead of guessing the columns again.
 */

export const TEMPLATE_NAME_MAX = 80;

/** How a Template Mapping is written in a message. */
export const mentionToken = (name: string): string => `@"${name}"`;

const MENTION = /@"([^"\n]+)"/g;

const nameKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

/** The mention being typed right before the caret: where its `@` is and the text after it. */
export interface MentionQuery {
  start: number;
  query: string;
}

export const mentionAt = (text: string, caret: number): MentionQuery | null => {
  const match = /(^|\s)@"?([^\n@"]{0,60})$/.exec(text.slice(0, caret));
  if (!match) return null;
  return { start: match.index + (match[1] ?? '').length, query: match[2] ?? '' };
};

/** Templates whose name contains the query, best matches (name starts with it) first. */
export const filterMappings = (mappings: AiImportMapping[], query: string): AiImportMapping[] => {
  const q = nameKey(query);
  if (!q) return mappings;
  const hits = mappings.filter((m) => nameKey(m.name).includes(q));
  return [...hits.filter((m) => nameKey(m.name).startsWith(q)), ...hits.filter((m) => !nameKey(m.name).startsWith(q))];
};

/** The existing templates a text mentions, in order and without repeats. */
export const mentionedMappings = (text: string, mappings: AiMappingRef[]): AiMappingRef[] => {
  const byName = new Map(mappings.map((m) => [nameKey(m.name), m]));
  const found = new Map<UUID, AiMappingRef>();
  for (const match of text.matchAll(MENTION)) {
    const mapping = byName.get(nameKey(match[1] ?? ''));
    if (mapping && !found.has(mapping.id)) found.set(mapping.id, { id: mapping.id, name: mapping.name });
  }
  return [...found.values()];
};

export type MentionSegment = { type: 'text'; text: string } | { type: 'mention'; text: string; mapping: AiMappingRef };

/** Splits a text into plain runs and mentions of the given templates; other `@"…"` stay plain text. */
export const splitMentions = (text: string, mappings: AiMappingRef[]): MentionSegment[] => {
  const byName = new Map(mappings.map((m) => [nameKey(m.name), m]));
  const segments: MentionSegment[] = [];
  let last = 0;
  for (const match of text.matchAll(MENTION)) {
    const mapping = byName.get(nameKey(match[1] ?? ''));
    if (!mapping) continue;
    if (match.index > last) segments.push({ type: 'text', text: text.slice(last, match.index) });
    segments.push({ type: 'mention', text: match[0], mapping });
    last = match.index + match[0].length;
  }
  if (last < text.length) segments.push({ type: 'text', text: text.slice(last) });
  return segments;
};

/** Why a template name cannot be used, or null. Names are unique ignoring case and spacing. */
export const templateNameProblem = (name: string, mappings: AiMappingRef[], exceptId?: UUID): string | null => {
  const trimmed = name.trim();
  if (!trimmed) return 'Nama template wajib diisi.';
  if (trimmed.length > TEMPLATE_NAME_MAX) return `Nama template paling panjang ${TEMPLATE_NAME_MAX} karakter.`;
  if (/["\n]/.test(trimmed)) return 'Nama template tidak boleh berisi tanda kutip (").';
  if (mappings.some((m) => m.id !== exceptId && nameKey(m.name) === nameKey(trimmed))) {
    return 'Nama template sudah dipakai. Pilih nama lain, misalnya dengan nomor versi baru.';
  }
  return null;
};
