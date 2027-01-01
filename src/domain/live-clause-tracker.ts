import type { LiveTranscriptState } from './transcript.store';
import { joinWords } from './transcript.store';

const CJK_REGEX = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
const HANGUL_REGEX = /[\uac00-\ud7af]/;
const HAS_CONTENT_REGEX = /[\p{L}\p{N}]/u;
const TERMINAL_PUNCT_END_REGEX = /[.!?。？！]+$/;
const ELLIPSIS_END_REGEX = /(?:\.{2,}|…+)$/;
const ELLIPSIS_REGEX = /\s*(?:\.{2,}|…+)\s*/g;
const ABBREVIATION_END_REGEX = /\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc|e\.g|i\.e)\.$/i;
const CLAUSE_PUNCT_END_REGEX = /[,;:、，；：]$/;
const CLAUSE_PUNCT_REGEX = /[,;:](?=\s)|[、，；：]|\.{2,}|…+/g;
const NON_CONTENT_REGEX = /[^\p{L}\p{N}]+/gu;

const ANCHOR_LENGTH = 24;
const RESYNC_WINDOW_CHARS = 280;
const MIN_CLAUSE_CUT_RATIO = 0.4;
const WORD_CUT_RATIO = 0.6;

/** Ngưỡng tính theo "đơn vị": từ với chữ Latin, ký tự với CJK. */
interface SegmentLimits {
  readonly minSentenceUnits: number;
  readonly firstDraftUnits: number;
  readonly draftGrowthUnits: number;
  readonly clauseGrowthUnits: number;
  readonly maxChars: number;
  /** Người nói ngừng mà phần dở ngắn hơn mức này thì chưa đủ nghĩa để dịch. */
  readonly minFlushUnits: number;
}

const LATIN_LIMITS: SegmentLimits = {
  minSentenceUnits: 4,
  firstDraftUnits: 5,
  draftGrowthUnits: 6,
  clauseGrowthUnits: 4,
  maxChars: 240,
  minFlushUnits: 2,
};
const CJK_LIMITS: SegmentLimits = {
  minSentenceUnits: 6,
  firstDraftUnits: 9,
  draftGrowthUnits: 12,
  clauseGrowthUnits: 7,
  maxChars: 48,
  minFlushUnits: 4,
};
/** Tiếng Hàn viết có khoảng trắng nên cùng một ý dài hơn tiếng Nhật, Trung. */
const KOREAN_LIMITS: SegmentLimits = { ...CJK_LIMITS, maxChars: 90 };

/** Toàn bộ phần đã nói của một câu (không phải mảnh rời) để bản dịch luôn đủ ngữ cảnh. */
export interface SentenceDraft {
  readonly id: number;
  readonly text: string;
  /** Đã nói xong. Câu quá ngắn vẫn có thể được nối thêm câu sau. */
  readonly complete: boolean;
}

interface Segment {
  readonly text: string;
  readonly end: number;
  readonly complete: boolean;
  /** Bị cắt vì quá dài chứ không phải hết câu, nên chỗ cắt còn có thể đổi. */
  readonly overflow: boolean;
}

interface EmittedMark {
  readonly id: number;
  readonly normalized: string;
  readonly units: number;
  readonly complete: boolean;
}

function limitsFor(text: string): SegmentLimits {
  if (!CJK_REGEX.test(text)) return LATIN_LIMITS;
  return HANGUL_REGEX.test(text) ? KOREAN_LIMITS : CJK_LIMITS;
}

function countUnits(text: string): number {
  if (CJK_REGEX.test(text)) return text.replace(NON_CONTENT_REGEX, '').length;
  return text.split(/\s+/).filter((word) => HAS_CONTENT_REGEX.test(word)).length;
}

/** Bỏ dấu câu/hoa thường để việc ASR chỉ sửa dấu không kích hoạt dịch lại. */
function normalize(text: string): string {
  return text.toLowerCase().replace(NON_CONTENT_REGEX, '');
}

function isRealSentenceEnd(prefix: string): boolean {
  return !ABBREVIATION_END_REGEX.test(prefix) && !ELLIPSIS_END_REGEX.test(prefix);
}

function findSentenceEnd(text: string, segmenter: Intl.Segmenter, minUnits: number): number {
  for (const part of segmenter.segment(text)) {
    const prefix = text.slice(0, part.index + part.segment.length).trimEnd();
    if (!TERMINAL_PUNCT_END_REGEX.test(prefix) || !isRealSentenceEnd(prefix)) continue;
    if (countUnits(prefix) >= minUnits) return prefix.length;
  }
  return -1;
}

/**
 * Câu quá dài hoặc ASR không chấm câu: ưu tiên cắt ở dấu ngắt vế cuối cùng còn vừa khung phụ đề.
 * Nếu không có, cắt ở ranh giới từ quanh 60% để phần sau vẫn đủ ngữ cảnh thay vì còn vài từ lẻ.
 */
function findOverflowCut(text: string, maxChars: number, lang: string): number {
  let clauseCut = -1;
  for (const match of text.slice(0, maxChars).matchAll(CLAUSE_PUNCT_REGEX)) {
    clauseCut = match.index + match[0].length;
  }
  if (clauseCut >= maxChars * MIN_CLAUSE_CUT_RATIO) return clauseCut;

  const target = Math.floor(maxChars * WORD_CUT_RATIO);
  const words = new Intl.Segmenter(lang, { granularity: 'word' });
  const wordStart = words.segment(text).containing(target)?.index ?? target;
  return wordStart > 0 ? wordStart : target;
}

function splitSegments(full: string, from: number, lang: string): readonly Segment[] {
  const segmenter = new Intl.Segmenter(lang, { granularity: 'sentence' });
  const segments: Segment[] = [];
  let cursor = from;

  while (cursor < full.length) {
    const rest = full.slice(cursor);
    const body = rest.trimStart();
    if (!body) break;
    const start = cursor + rest.length - body.length;
    const { maxChars, minSentenceUnits } = limitsFor(body.slice(0, LATIN_LIMITS.maxChars));

    const sentenceEnd = findSentenceEnd(body, segmenter, minSentenceUnits);
    const overflow = body.length > maxChars && (sentenceEnd < 0 || sentenceEnd > maxChars);
    const length = overflow ? findOverflowCut(body, maxChars, lang) : sentenceEnd;
    const complete = length > 0;
    const end = complete ? start + length : full.length;
    segments.push({ text: full.slice(start, end), end, complete, overflow });
    cursor = end;
  }
  return segments;
}

/** "Hay lắm.": quá ngắn nên còn chờ ghép với câu sau, nhưng đã được chốt thì là đã nói xong. */
function isShortSentenceDone(segment: Segment, committedLength: number): boolean {
  if (segment.end > committedLength) return false;
  return TERMINAL_PUNCT_END_REGEX.test(segment.text) && isRealSentenceEnd(segment.text);
}

/** Câu vừa xong mà chỉ đổi dấu câu vẫn phải báo một lần, để dòng dịch biết đó là bản cuối. */
function isFirstClose(segment: Segment, previous: EmittedMark, normalized: string): boolean {
  if (!segment.complete || previous.complete) return false;
  return !segment.overflow || previous.normalized === normalized;
}

function toTranslationSource(text: string): string {
  return text.replace(ELLIPSIS_REGEX, ' ').trim();
}

export class LiveClauseTracker {
  private anchor = 0;
  private anchorText = '';
  private anchorId = 0;
  private emitted: EmittedMark | null = null;
  private lang = 'en';

  setLanguage(lang: string): void {
    this.lang = lang || 'en';
  }

  reset(): void {
    this.anchor = 0;
    this.anchorText = '';
    this.anchorId = 0;
    this.emitted = null;
  }

  /** Khi vừa bật dịch giữa chừng: bỏ qua các câu cũ, chỉ dịch câu đang nói. */
  syncToLatest(state: LiveTranscriptState): SentenceDraft | null {
    this.resync(joinWords([...state.committed, ...state.open]));
    return this.consume(state, true).at(-1) ?? null;
  }

  /** `flushDraft`: người nói đã ngừng, dịch luôn phần đang dở dù chưa đủ ngưỡng. */
  consume(state: LiveTranscriptState, flushDraft = false): readonly SentenceDraft[] {
    const committed = joinWords(state.committed);
    const full = joinWords([...state.committed, ...state.open]);
    this.reconcileAnchor(full);

    const segments = splitSegments(full, this.anchor, this.lang);
    const baseId = this.anchorId;
    const drafts: SentenceDraft[] = [];
    segments.forEach((segment, index) => {
      const isLast = index === segments.length - 1;
      const complete = segment.complete || isShortSentenceDone(segment, committed.length);
      const draft = this.toDraft({ ...segment, complete }, baseId + index, isLast, flushDraft);
      if (draft) drafts.push(draft);
      if (segment.complete && segment.end <= committed.length) {
        this.moveAnchor(full, segment.end, baseId + index + 1);
      }
    });
    return drafts;
  }

  private toDraft(
    segment: Segment,
    id: number,
    isLast: boolean,
    flushDraft: boolean,
  ): SentenceDraft | null {
    const text = toTranslationSource(segment.text);
    if (!HAS_CONTENT_REGEX.test(text)) return null;
    const previous = this.emitted;
    if (previous && id < previous.id && !isLast) return null;

    const normalized = normalize(text);
    const sameSentence = previous?.id === id;
    const isRepeat = sameSentence && previous.normalized.startsWith(normalized);
    if (isRepeat && !isFirstClose(segment, previous, normalized)) return null;

    const units = countUnits(text);
    const previousUnits = sameSentence ? previous.units : 0;
    const isDue = flushDraft
      ? units >= limitsFor(text).minFlushUnits || TERMINAL_PUNCT_END_REGEX.test(text)
      : this.isDraftDue(text, units, previousUnits);
    if (!segment.complete && !isDue) return null;

    this.emitted = { id, normalized, units, complete: segment.complete };
    return { id, text, complete: segment.complete };
  }

  private isDraftDue(text: string, units: number, previousUnits: number): boolean {
    const limits = limitsFor(text);
    if (TERMINAL_PUNCT_END_REGEX.test(text) && isRealSentenceEnd(text)) return true;
    if (units < limits.firstDraftUnits) return false;
    if (previousUnits === 0) return true;
    const growth = units - previousUnits;
    if (CLAUSE_PUNCT_END_REGEX.test(text)) return growth >= limits.clauseGrowthUnits;
    return growth >= limits.draftGrowthUnits;
  }

  private moveAnchor(full: string, end: number, id: number): void {
    this.anchor = end;
    this.anchorText = full.slice(Math.max(0, end - ANCHOR_LENGTH), end);
    this.anchorId = id;
  }

  /** Sự kiện `replace` có thể viết lại phần đã chốt; tìm lại mốc câu thay vì dịch lệch vị trí. */
  private reconcileAnchor(full: string): void {
    if (this.anchor === 0) return;
    if (full.slice(this.anchor - this.anchorText.length, this.anchor) === this.anchorText) return;
    const found = full.lastIndexOf(this.anchorText);
    if (found >= 0) {
      this.anchor = found + this.anchorText.length;
      return;
    }
    this.resync(full);
  }

  private resync(full: string): void {
    const windowStart = Math.max(0, full.length - RESYNC_WINDOW_CHARS);
    const nextSpace = windowStart > 0 ? full.indexOf(' ', windowStart) : -1;
    const from = nextSpace >= 0 ? nextSpace : windowStart;
    const previousEnd = splitSegments(full, from, this.lang).at(-2)?.end ?? from;
    this.moveAnchor(full, previousEnd, (this.emitted?.id ?? this.anchorId) + 1);
  }
}
