import { getCommittedGrowth, isSentenceEnd, joinTokens, toCaptionTokens } from './caption-tokens';
import type { SubtitleDisplayPayload, TinyAsrWord } from './tinyasr.types';
import type { LiveTranscriptState } from './transcript.store';

const WIDE_CHAR_REGEX = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
const CLAUSE_END_REGEX = /[,;:、，；：]$/;

/** Vừa một dòng ở cỡ chữ mặc định; video hẹp hoặc chữ lớn thì thành hai dòng. */
const MAX_LATIN_CHARS = 72;
const MAX_WIDE_CHARS = 32;
const MIN_CLAUSE_FILL = 0.4;
/** Ít từ hơn mức này thì chưa đáng thay câu người xem đang đọc. */
const MIN_NEW_TOKENS = 3;
/** Câu đã chốt thà dài hơn một chút còn hơn lật sang trang chỉ có vài từ. */
const MIN_LAST_PAGE_TOKENS = 5;
const PAUSE_BREAK_SEC = 1.2;
const REPLACE_CONTEXT_WORDS = 60;

function maxCharsFor(text: string): number {
  return WIDE_CHAR_REGEX.test(text) ? MAX_WIDE_CHARS : MAX_LATIN_CHARS;
}

function isSpeechBreak(token: TinyAsrWord, next: TinyAsrWord): boolean {
  if (isSentenceEnd(token)) return true;
  if (token.end === undefined || next.start === undefined) return false;
  return next.start - token.end >= PAUSE_BREAK_SEC;
}

/** Vị trí bắt đầu của câu/trang kế tiếp, hoặc -1 nếu phần còn lại vẫn vừa một phụ đề. */
function findNextStart(tokens: readonly TinyAsrWord[], start: number): number {
  let clauseCut = -1;
  for (let end = start + 1; end <= tokens.length; end++) {
    const text = joinTokens(tokens.slice(start, end));
    const maxChars = maxCharsFor(text);
    if (text.length > maxChars) return clauseCut > 0 ? clauseCut : Math.max(start + 1, end - 1);

    const token = tokens[end - 1];
    const next = tokens[end];
    if (!token || !next) return -1;
    if (end - start >= MIN_NEW_TOKENS && isSpeechBreak(token, next)) return end;
    if (CLAUSE_END_REGEX.test(token.text) && text.length >= maxChars * MIN_CLAUSE_FILL) {
      clauseCut = end;
    }
  }
  return -1;
}

interface CaptionPage {
  readonly start: number;
  readonly end: number;
}

/** `complete`: câu đã chốt, vài từ lẻ cuối câu được gộp vào trang trước thay vì chờ thêm. */
function findLatestPage(
  tokens: readonly TinyAsrWord[],
  from: number,
  complete: boolean,
): CaptionPage {
  let start = from;
  for (;;) {
    const next = findNextStart(tokens, start);
    if (next < 0) return { start, end: tokens.length };
    const remaining = tokens.length - next;
    if (complete && remaining < MIN_LAST_PAGE_TOKENS) return { start, end: tokens.length };
    if (remaining < MIN_NEW_TOKENS) return { start, end: next };
    start = next;
  }
}

/**
 * Mỗi lúc chỉ hiện một câu (hoặc một trang của câu dài). Câu vừa xong được giữ lại
 * cho tới khi câu mới có đủ vài từ, và câu cũ không bao giờ đứng chung với câu mới.
 */
export class LiveCaption {
  private committed: readonly TinyAsrWord[] = [];
  private pageStart = 0;
  private finished = '';
  private lang = 'en';

  setLanguage(lang: string): void {
    this.lang = lang || 'en';
  }

  reset(): void {
    this.committed = [];
    this.pageStart = 0;
    this.finished = '';
  }

  update(state: LiveTranscriptState): SubtitleDisplayPayload {
    this.settle(state.committed);
    const open = toCaptionTokens(state.open, this.lang);
    this.pageStart = Math.min(this.pageStart, Math.max(0, open.length - 1));
    const page = findLatestPage(open, this.pageStart, false);
    this.pageStart = page.start;

    const isTooShort = page.start === 0 && page.end < MIN_NEW_TOKENS;
    if (isTooShort && this.finished) return { committedLine: this.finished, liveLine: '' };
    return { committedLine: '', liveLine: joinTokens(open.slice(page.start, page.end)) };
  }

  private settle(committed: readonly TinyAsrWord[]): void {
    const growth = getCommittedGrowth(this.committed, committed);
    this.committed = committed;
    if (growth?.length === 0) return;
    if (growth === null) this.pageStart = 0;

    const tokens = toCaptionTokens(growth ?? committed.slice(-REPLACE_CONTEXT_WORDS), this.lang);
    if (this.pageStart >= tokens.length) {
      // Người xem đã được chuyển sang câu sau, phần vừa chốt không cần hiện lại.
      this.pageStart -= tokens.length;
      return;
    }
    const page = findLatestPage(tokens, this.pageStart, true);
    this.finished = joinTokens(tokens.slice(page.start, page.end));
    this.pageStart = 0;
  }
}
