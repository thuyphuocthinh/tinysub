import type { SessionTranscriptRecord, TranscriptCue } from './tinyasr.types';

/** Chỉ bỏ dấu của chữ Latin: dấu của tiếng Nhật, Thái, Hàn là một phần của chữ. */
const LATIN_MARKS_REGEX = /[\u0300-\u036f]/g;

export interface SessionMatch {
  readonly session: SessionTranscriptRecord;
  /** Rỗng khi chỉ có tên video khớp. */
  readonly cues: readonly TranscriptCue[];
}

/** "Lịch sử" và "lich su" thành cùng một chuỗi. */
export function foldForSearch(text: string): string {
  const folded = text.normalize('NFD').replace(LATIN_MARKS_REGEX, '').normalize('NFC');
  return folded.toLowerCase().replace(/đ/g, 'd').replace(/\s+/g, ' ').trim();
}

export function searchCues(
  cues: readonly TranscriptCue[],
  query: string,
): readonly TranscriptCue[] {
  const needle = foldForSearch(query);
  if (!needle) return cues;
  return cues.filter(({ text, translatedText = '' }) =>
    [text, translatedText].some((value) => foldForSearch(value).includes(needle)),
  );
}

export function searchSessions(
  sessions: readonly SessionTranscriptRecord[],
  query: string,
): readonly SessionMatch[] {
  const needle = foldForSearch(query);
  if (!needle) return sessions.map((session) => ({ session, cues: [] }));
  return sessions
    .map((session) => ({ session, cues: searchCues(session.cues, needle) }))
    .filter(({ session, cues }) => cues.length > 0 || foldForSearch(session.title).includes(needle));
}
