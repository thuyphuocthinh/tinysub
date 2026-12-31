import type {
  SubtitleDisplayPayload,
  TinyAsrStreamEvent,
  TinyAsrWord,
} from './tinyasr.types';

const MAX_LATIN_DISPLAY_CHARS = 112;
const MAX_CJK_DISPLAY_CHARS = 48;
const MIN_LATIN_TAIL_CHARS = 18;
const MIN_CJK_TAIL_CHARS = 8;
const CJK_REGEX = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
const SENTENCE_BREAK_REGEX = /(?:[.!?]\s+|[。？！]\s*)/g;
const CJK_CLAUSE_BREAK_REGEX = /[、，,;；]\s*/g;

export interface LiveTranscriptState {
  readonly committed: readonly TinyAsrWord[];
  readonly open: readonly TinyAsrWord[];
  readonly tail: readonly TinyAsrWord[];
}

export const EMPTY_LIVE_TRANSCRIPT: LiveTranscriptState = {
  committed: [],
  open: [],
  tail: [],
};

export function joinWords(words: readonly TinyAsrWord[]): string {
  const parts: string[] = [];
  for (const word of words) {
    if (word.text === '\n' || word.text === '\n\n') {
      if (parts.length > 0 && parts[parts.length - 1] !== ' ') parts.push(' ');
      continue;
    }
    const needsSpace = parts.length > 0 && !word.join && parts[parts.length - 1] !== ' ';
    if (needsSpace) parts.push(' ');
    parts.push(word.text);
  }
  return parts.join('').replace(/\s+/g, ' ').trim();
}

export function applyStreamEvents(
  state: LiveTranscriptState,
  events: readonly TinyAsrStreamEvent[],
): LiveTranscriptState {
  let committed = state.committed;
  let open = state.open;
  let tail = state.tail;

  for (const event of events) {
    if (event.type === 'commit') {
      committed = [...committed, ...event.words];
      open = [];
      tail = [];
      continue;
    }
    if (event.type === 'replace') {
      committed = [...event.words];
      open = [];
      tail = [];
      continue;
    }
    open = event.open;
    tail = event.tail;
  }

  return { committed, open, tail };
}

function findBoundarySlice(
  text: string,
  minStart: number,
  minTailChars: number,
  regex: RegExp,
): string | null {
  regex.lastIndex = 0;
  let candidate: string | null = null;
  for (let match = regex.exec(text); match !== null; match = regex.exec(text)) {
    const startAfter = match.index + match[0].length;
    if (startAfter >= minStart && text.length - startAfter >= minTailChars) {
      candidate = text.slice(startAfter).trim();
    }
  }
  return candidate;
}

function findSentenceAlignedTail(
  text: string,
  maxChars: number,
  minTailChars: number,
  isCjk: boolean,
): string {
  if (text.length <= maxChars) return text;
  const minStart = text.length - maxChars;

  const sentenceTail = findBoundarySlice(text, minStart, minTailChars, SENTENCE_BREAK_REGEX);
  if (sentenceTail) return sentenceTail;

  if (isCjk) {
    const clauseTail = findBoundarySlice(text, minStart, minTailChars, CJK_CLAUSE_BREAK_REGEX);
    if (clauseTail) return clauseTail;
    return text.slice(minStart).trim();
  }

  const slice = text.slice(minStart);
  const firstSpace = slice.indexOf(' ');
  return firstSpace > 0 ? slice.slice(firstSpace + 1).trim() : slice.trim();
}

/** Chuyển trạng thái streaming thành 2 phần gọn cho thanh phụ đề: câu chốt ưu tiên đầu câu + đoạn đang đoán. */
export function buildSubtitleDisplay(state: LiveTranscriptState): SubtitleDisplayPayload {
  const committedText = joinWords([...state.committed, ...state.open]);
  const liveText = joinWords(state.tail);
  const isCjk = CJK_REGEX.test(committedText) || CJK_REGEX.test(liveText);
  const maxChars = isCjk ? MAX_CJK_DISPLAY_CHARS : MAX_LATIN_DISPLAY_CHARS;
  const minTail = isCjk ? MIN_CJK_TAIL_CHARS : MIN_LATIN_TAIL_CHARS;

  if (!liveText) {
    return {
      committedLine: findSentenceAlignedTail(committedText, maxChars, minTail, isCjk),
      liveLine: '',
    };
  }
  return {
    committedLine: findSentenceAlignedTail(committedText, maxChars, minTail, isCjk),
    liveLine: findSentenceAlignedTail(liveText, Math.floor(maxChars / 2), Math.floor(minTail / 2), isCjk),
  };
}
