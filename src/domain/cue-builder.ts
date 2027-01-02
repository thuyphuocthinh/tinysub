import type {
  CommittedSpeechChunk,
  TinyAsrStreamEvent,
  TinyAsrWord,
  TranscriptCue,
} from './tinyasr.types';
import { isSentenceEnd, joinTokens, toCaptionTokens } from './caption-tokens';
import type { LinePart } from './line-part';
import { splitLongLine } from './line-splitter';
import { joinWords } from './transcript.store';

const MAX_MERGED_CUE_CHARS = 110;
const MAX_MERGE_GAP_SEC = 4;
const MIN_DURATION_SEC = 0.6;
const MAX_DURATION_SEC = 15;
const FALLBACK_SEC_PER_CHAR = 0.06;
const TERMINAL_PUNCTUATION_REGEX = /[.!?。？！]$/;

export interface IncomingCueInput {
  readonly text: string;
  readonly translatedText?: string;
  readonly startSec: number;
  readonly endSec: number;
  readonly seekable: boolean;
  readonly createdAt: number;
  readonly parts?: readonly LinePart[];
}

export interface BookmarkLatestResult {
  readonly cues: readonly TranscriptCue[];
  readonly changed: boolean;
  readonly bookmarkedCue: TranscriptCue | null;
}

function estimateDurationSec(words: readonly TinyAsrWord[], text: string): number {
  let firstStart: number | null = null;
  let lastEnd: number | null = null;

  for (const word of words) {
    if (typeof word.start === 'number' && Number.isFinite(word.start)) {
      if (firstStart === null || word.start < firstStart) firstStart = word.start;
    }
    if (typeof word.end === 'number' && Number.isFinite(word.end)) {
      if (lastEnd === null || word.end > lastEnd) lastEnd = word.end;
    }
  }

  if (firstStart !== null && lastEnd !== null && lastEnd > firstStart) {
    const raw = Math.max(MIN_DURATION_SEC, Math.min(MAX_DURATION_SEC, lastEnd - firstStart));
    return Math.round(raw * 1_000) / 1_000;
  }
  return Math.max(1.2, Math.min(8, text.length * FALLBACK_SEC_PER_CHAR));
}

function splitSentences(
  words: readonly TinyAsrWord[],
  lang: string,
): readonly (readonly TinyAsrWord[])[] {
  const sentences: TinyAsrWord[][] = [];
  let current: TinyAsrWord[] = [];
  for (const token of toCaptionTokens(words, lang)) {
    current.push(token);
    if (!isSentenceEnd(token)) continue;
    sentences.push(current);
    current = [];
  }
  return current.length > 0 ? [...sentences, current] : sentences;
}

/** Mỗi câu thành một mục riêng; tiếng viết liền không có mốc từng từ nên chia giờ theo độ dài. */
export function extractCommittedChunks(
  events: readonly TinyAsrStreamEvent[],
  lang: string,
  now: number,
): readonly CommittedSpeechChunk[] {
  const words = events.flatMap((event) => (event.type === 'commit' ? event.words : []));
  const totalSec = estimateDurationSec(words, joinWords(words));
  const batchEnd = words.at(-1)?.end;
  const batchEndAt = words.at(-1)?.spokenEndAt ?? now;
  const sentences = splitSentences(words, lang).map((tokens) => {
    const text = joinTokens(tokens);
    return { tokens, text, end: tokens.at(-1)?.end };
  });
  const totalChars = Math.max(1, sentences.reduce((sum, item) => sum + item.text.length, 0));

  let charsAfter = totalChars;
  return sentences.flatMap(({ tokens, text, end }) => {
    if (!text) return [];
    charsAfter -= text.length;
    const toChunk = (durationSec: number, trailSec: number): CommittedSpeechChunk => {
      const endAt = batchEndAt - trailSec * 1_000;
      const parts = splitLongLine(tokens, durationSec);
      const chunk = { text, startAt: endAt - durationSec * 1_000, endAt };
      return parts.length > 0 ? { ...chunk, parts } : chunk;
    };
    if (sentences.length === 1) return [toChunk(totalSec, 0)];
    if (end !== undefined && batchEnd !== undefined) {
      const trailSec = Math.max(0, batchEnd - end);
      return [toChunk(estimateDurationSec(tokens, text), trailSec)];
    }
    const secPerChar = totalSec / totalChars;
    return [toChunk(text.length * secPerChar, charsAfter * secPerChar)];
  });
}

function canMergeWithPrevious(last: TranscriptCue, incoming: IncomingCueInput): boolean {
  if (TERMINAL_PUNCTUATION_REGEX.test(last.text)) return false;
  if (last.seekable !== incoming.seekable) return false;
  if (incoming.startSec < last.startSec - 1) return false;
  if (incoming.startSec - last.endSec > MAX_MERGE_GAP_SEC) return false;
  return last.text.length + 1 + incoming.text.length <= MAX_MERGED_CUE_CHARS;
}

function combineOptionalTranslation(prev: string | undefined, next: string | undefined): string | undefined {
  const cleanNext = next?.trim();
  if (!cleanNext) return prev;
  const cleanPrev = prev?.trim();
  if (!cleanPrev) return cleanNext;
  return `${cleanPrev} ${cleanNext}`;
}

/** Nghe lại làm danh sách ngắn đi nên số câu có thể lặp lại; mã trùng thì bản dịch ghi nhầm câu. */
function nextCueId(cues: readonly TranscriptCue[], createdAt: number): string {
  const used = new Set(cues.map((cue) => cue.id));
  let order = cues.length + 1;
  while (used.has(`cue-${createdAt}-${order}`)) order += 1;
  return `cue-${createdAt}-${order}`;
}

function withOptionalTranslation(cue: TranscriptCue, text: string | undefined): TranscriptCue {
  const clean = text?.trim();
  if (!clean) return cue;
  return { ...cue, translatedText: clean };
}

export function mergeCommittedCue(
  cues: readonly TranscriptCue[],
  incoming: IncomingCueInput,
): readonly TranscriptCue[] {
  const cleanText = incoming.text.trim();
  if (!cleanText) return cues;

  const normalizedStart = Math.max(0, incoming.startSec);
  const normalizedEnd = Math.max(normalizedStart + MIN_DURATION_SEC, incoming.endSec);
  const normalized: IncomingCueInput = {
    ...incoming,
    text: cleanText,
    startSec: normalizedStart,
    endSec: normalizedEnd,
  };

  const last = cues[cues.length - 1];
  if (last && canMergeWithPrevious(last, normalized)) {
    const mergedTranslation = combineOptionalTranslation(
      last.translatedText,
      incoming.translatedText,
    );
    const updatedBase: TranscriptCue = {
      ...last,
      text: `${last.text} ${cleanText}`,
      endSec: Math.max(last.endSec, normalizedEnd),
      // Câu vừa dài thêm: các đoạn chia theo câu cũ không còn đúng chỗ.
      parts: undefined,
    };
    return [...cues.slice(0, -1), withOptionalTranslation(updatedBase, mergedTranslation)];
  }

  const baseCue: TranscriptCue = {
    id: nextCueId(cues, incoming.createdAt),
    text: cleanText,
    startSec: normalizedStart,
    endSec: normalizedEnd,
    seekable: incoming.seekable,
    bookmarked: false,
    createdAt: incoming.createdAt,
    ...(incoming.parts ? { parts: incoming.parts } : {}),
  };
  return [...cues, withOptionalTranslation(baseCue, incoming.translatedText)];
}

export function setCueTranslation(
  cues: readonly TranscriptCue[],
  cueId: string,
  translatedText: string,
): readonly TranscriptCue[] {
  const clean = translatedText.trim();
  if (!clean) return cues;
  return cues.map((cue) => {
    if (cue.id !== cueId) return cue;
    return { ...cue, translatedText: clean };
  });
}

export function toggleCueBookmark(
  cues: readonly TranscriptCue[],
  cueId: string,
): readonly TranscriptCue[] {
  return cues.map((cue) => {
    if (cue.id !== cueId) return cue;
    return { ...cue, bookmarked: !cue.bookmarked };
  });
}

export function bookmarkLatestCue(cues: readonly TranscriptCue[]): BookmarkLatestResult {
  const last = cues[cues.length - 1];
  if (!last) return { cues, changed: false, bookmarkedCue: null };
  if (last.bookmarked) return { cues, changed: false, bookmarkedCue: last };

  const updated: TranscriptCue = { ...last, bookmarked: true };
  return {
    cues: [...cues.slice(0, -1), updated],
    changed: true,
    bookmarkedCue: updated,
  };
}
