import type {
  CommittedSpeechChunk,
  TinyAsrStreamEvent,
  TinyAsrWord,
  TranscriptCue,
} from './tinyasr.types';
import { joinWords } from './transcript.store';

const MAX_MERGED_CUE_CHARS = 110;
const MAX_MERGE_GAP_SEC = 4;
const MIN_DURATION_SEC = 0.6;
const MAX_DURATION_SEC = 15;
const FALLBACK_SEC_PER_CHAR = 0.06;
const TERMINAL_PUNCTUATION_REGEX = /[.!?。？！]$/;

export interface IncomingCueInput {
  readonly text: string;
  readonly startSec: number;
  readonly endSec: number;
  readonly seekable: boolean;
  readonly createdAt: number;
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
    return Math.max(MIN_DURATION_SEC, Math.min(MAX_DURATION_SEC, lastEnd - firstStart));
  }
  return Math.max(1.2, Math.min(8, text.length * FALLBACK_SEC_PER_CHAR));
}

export function extractCommittedChunk(
  events: readonly TinyAsrStreamEvent[],
): CommittedSpeechChunk | null {
  const committedWords: TinyAsrWord[] = [];
  for (const event of events) {
    if (event.type === 'commit') committedWords.push(...event.words);
  }
  if (committedWords.length === 0) return null;

  const text = joinWords(committedWords);
  if (!text) return null;
  return { text, durationSec: estimateDurationSec(committedWords, text) };
}

function canMergeWithPrevious(last: TranscriptCue, incoming: IncomingCueInput): boolean {
  if (TERMINAL_PUNCTUATION_REGEX.test(last.text)) return false;
  if (last.seekable !== incoming.seekable) return false;
  if (incoming.startSec < last.startSec - 1) return false;
  if (incoming.startSec - last.endSec > MAX_MERGE_GAP_SEC) return false;
  return last.text.length + 1 + incoming.text.length <= MAX_MERGED_CUE_CHARS;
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
    const merged: TranscriptCue = {
      ...last,
      text: `${last.text} ${cleanText}`,
      endSec: Math.max(last.endSec, normalizedEnd),
    };
    return [...cues.slice(0, -1), merged];
  }

  const nextCue: TranscriptCue = {
    id: `cue-${incoming.createdAt}-${cues.length + 1}`,
    text: cleanText,
    startSec: normalizedStart,
    endSec: normalizedEnd,
    seekable: incoming.seekable,
    bookmarked: false,
    createdAt: incoming.createdAt,
  };
  return [...cues, nextCue];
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
