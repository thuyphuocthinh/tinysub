import type { TinyAsrWord, TranscriptCue } from './tinyasr.types';
import { joinWords } from './transcript.store';

export const MAX_STUDIO_FILE_BYTES = 250 * 1024 * 1024;
export const STUDIO_ACCEPTED_EXTENSIONS = [
  '.mp4',
  '.webm',
  '.mov',
  '.mkv',
  '.mp3',
  '.m4a',
  '.wav',
  '.ogg',
  '.flac',
  '.aac',
] as const;

const MAX_LATIN_CUE_CHARS = 84;
const MAX_CJK_CUE_CHARS = 50;
const MAX_CUE_DURATION_SEC = 6.5;
const MIN_CUE_DURATION_SEC = 0.5;
const MIN_LATIN_SENTENCE_CHARS = 18;
const MIN_CJK_SENTENCE_CHARS = 8;
const SILENCE_GAP_SPLIT_SEC = 1.2;
const SENTENCE_END_REGEX = /[.!?。？！]$/;
const CJK_REGEX = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;

export type StudioFileValidationError = 'empty_file' | 'file_too_large' | 'unsupported_format';

export type StudioFileValidationResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: StudioFileValidationError };

export function validateStudioFile(
  name: string,
  mimeType: string,
  sizeBytes: number,
): StudioFileValidationResult {
  if (sizeBytes <= 0) return { ok: false, reason: 'empty_file' };
  if (sizeBytes > MAX_STUDIO_FILE_BYTES) return { ok: false, reason: 'file_too_large' };

  const normalizedMime = mimeType.toLowerCase();
  if (normalizedMime.startsWith('audio/') || normalizedMime.startsWith('video/')) {
    return { ok: true };
  }
  const lowerName = name.toLowerCase();
  const hasSupportedExt = STUDIO_ACCEPTED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  if (hasSupportedExt) return { ok: true };
  return { ok: false, reason: 'unsupported_format' };
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function roundMs(seconds: number): number {
  return Math.round(Math.max(0, seconds) * 1_000) / 1_000;
}

function getCharLimits(sampleText: string): { readonly maxChars: number; readonly minSentence: number } {
  if (CJK_REGEX.test(sampleText)) {
    return { maxChars: MAX_CJK_CUE_CHARS, minSentence: MIN_CJK_SENTENCE_CHARS };
  }
  return { maxChars: MAX_LATIN_CUE_CHARS, minSentence: MIN_LATIN_SENTENCE_CHARS };
}

function packClauses(clauses: readonly string[], maxChars: number): string[] {
  const packed: string[] = [];
  let current = '';
  const flush = (): void => {
    if (current) {
      packed.push(current);
      current = '';
    }
  };

  for (const clause of clauses) {
    if (clause.length > maxChars) {
      flush();
      for (let off = 0; off < clause.length; off += maxChars) {
        packed.push(clause.slice(off, off + maxChars));
      }
      continue;
    }
    const separator = current && !CJK_REGEX.test(current) ? ' ' : '';
    const joined = current ? `${current}${separator}${clause}` : clause;
    if (joined.length <= maxChars) {
      current = joined;
    } else {
      flush();
      current = clause;
    }
  }
  flush();
  return packed;
}

function splitLongTextParts(text: string, maxChars: number): string[] {
  const sentences = text
    .split(/(?<=[.!?。？！])\s*/)
    .map((part) => part.trim())
    .filter(Boolean);

  const pieces: string[] = [];
  for (const sentence of sentences) {
    if (sentence.length <= maxChars) {
      pieces.push(sentence);
      continue;
    }
    const clauses = sentence
      .split(/(?<=[,、，;；])\s*/)
      .map((part) => part.trim())
      .filter(Boolean);
    pieces.push(...packClauses(clauses, maxChars));
  }
  return pieces;
}

function expandOversizedWord(word: TinyAsrWord): TinyAsrWord[] {
  const trimmed = word.text.trim();
  if (!trimmed || word.text === '\n' || word.text === '\n\n') return [word];
  const { maxChars } = getCharLimits(trimmed);
  const hasInternalSentence = /[.!?。？！]./.test(trimmed);
  if (trimmed.length <= maxChars && !hasInternalSentence) return [word];

  const parts = splitLongTextParts(trimmed, maxChars);
  if (parts.length <= 1) return [word];

  const totalChars = Math.max(1, parts.reduce((acc, part) => acc + part.length, 0));
  const hasTime = typeof word.start === 'number' && typeof word.end === 'number' && word.end > word.start;
  const startBase = hasTime ? (word.start as number) : 0;
  const duration = hasTime ? (word.end as number) - startBase : 0;

  const expanded: TinyAsrWord[] = [];
  let charCursor = 0;
  for (let idx = 0; idx < parts.length; idx++) {
    const part = parts[idx] ?? '';
    const partStart = roundMs(startBase + (duration * charCursor) / totalChars);
    charCursor += part.length;
    const partEnd = roundMs(startBase + (duration * charCursor) / totalChars);
    const joinFlag = idx === 0 ? word.join : false;
    if (hasTime) {
      expanded.push({ text: part, start: partStart, end: Math.max(partStart + 0.1, partEnd), join: joinFlag });
    } else {
      expanded.push({ text: part, join: joinFlag });
    }
  }
  return expanded;
}

function extractBounds(words: readonly TinyAsrWord[], fallbackStart: number): {
  readonly startSec: number;
  readonly endSec: number;
} {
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
  const startSec = roundMs(firstStart ?? fallbackStart);
  const rawEnd = lastEnd ?? startSec + MIN_CUE_DURATION_SEC;
  const endSec = roundMs(Math.max(startSec + MIN_CUE_DURATION_SEC, rawEnd));
  return { startSec, endSec };
}

function shouldBreakBeforeWord(
  bucket: readonly TinyAsrWord[],
  nextWord: TinyAsrWord,
  bucketStartSec: number,
): boolean {
  if (bucket.length === 0) return false;
  const prevWord = bucket[bucket.length - 1];
  const currentText = joinWords(bucket);
  const { maxChars, minSentence } = getCharLimits(`${currentText}${nextWord.text}`);

  if (
    prevWord &&
    typeof prevWord.end === 'number' &&
    typeof nextWord.start === 'number' &&
    nextWord.start - prevWord.end > SILENCE_GAP_SPLIT_SEC
  ) {
    return true;
  }

  if (currentText.length >= minSentence && SENTENCE_END_REGEX.test(currentText)) {
    return true;
  }

  const candidateText = joinWords([...bucket, nextWord]);
  if (candidateText.length > maxChars) return true;

  const nextEnd = nextWord.end ?? nextWord.start;
  if (typeof nextEnd === 'number' && nextEnd - bucketStartSec > MAX_CUE_DURATION_SEC) {
    return true;
  }
  return false;
}

export function buildCuesFromTimedWords(
  words: readonly TinyAsrWord[],
): readonly TranscriptCue[] {
  const normalizedWords = words.flatMap(expandOversizedWord);
  const cues: TranscriptCue[] = [];
  let bucket: TinyAsrWord[] = [];
  let cursorSec = 0;

  const flushBucket = (): void => {
    if (bucket.length === 0) return;
    const text = joinWords(bucket);
    if (!text) {
      bucket = [];
      return;
    }
    const bounds = extractBounds(bucket, cursorSec);
    cursorSec = bounds.endSec;
    cues.push({
      id: `file-cue-${cues.length + 1}`,
      text,
      startSec: bounds.startSec,
      endSec: bounds.endSec,
      seekable: true,
      bookmarked: false,
      createdAt: Math.round(bounds.startSec * 1_000),
    });
    bucket = [];
  };

  for (const word of normalizedWords) {
    if (word.text === '\n' || word.text === '\n\n') {
      flushBucket();
      continue;
    }
    const bucketStart = bucket[0]?.start ?? cursorSec;
    if (shouldBreakBeforeWord(bucket, word, bucketStart)) {
      flushBucket();
    }
    bucket.push(word);
  }
  flushBucket();
  return cues;
}

export function updateCueText(
  cues: readonly TranscriptCue[],
  cueId: string,
  nextText: string,
): readonly TranscriptCue[] {
  const clean = nextText.trim();
  if (!clean) return cues;
  return cues.map((cue) => (cue.id === cueId ? { ...cue, text: clean } : cue));
}

export function updateCueTranslationText(
  cues: readonly TranscriptCue[],
  cueId: string,
  nextTranslated: string,
): readonly TranscriptCue[] {
  const clean = nextTranslated.trim();
  return cues.map((cue) => {
    if (cue.id !== cueId) return cue;
    if (!clean) {
      const { translatedText: _removed, ...rest } = cue;
      void _removed;
      return rest;
    }
    return { ...cue, translatedText: clean };
  });
}
