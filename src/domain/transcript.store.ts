import type {
  SubtitleDisplayPayload,
  TinyAsrStreamEvent,
  TinyAsrWord,
} from './tinyasr.types';

const MAX_DISPLAY_CHARS = 112;
const MIN_SENTENCE_TAIL_CHARS = 18;
const SENTENCE_BREAK_REGEX = /[.!?。？！]\s+/g;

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

function findSentenceAlignedTail(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  const minStart = text.length - maxChars;

  SENTENCE_BREAK_REGEX.lastIndex = 0;
  for (
    let match = SENTENCE_BREAK_REGEX.exec(text);
    match !== null;
    match = SENTENCE_BREAK_REGEX.exec(text)
  ) {
    const startAfterPunct = match.index + match[0].length;
    if (startAfterPunct >= minStart && text.length - startAfterPunct >= MIN_SENTENCE_TAIL_CHARS) {
      return text.slice(startAfterPunct).trim();
    }
  }

  const slice = text.slice(minStart);
  const firstSpace = slice.indexOf(' ');
  return firstSpace > 0 ? slice.slice(firstSpace + 1).trim() : slice.trim();
}

/** Chuyển trạng thái streaming thành 2 phần gọn cho thanh phụ đề: câu chốt ưu tiên đầu câu + đoạn đang đoán. */
export function buildSubtitleDisplay(state: LiveTranscriptState): SubtitleDisplayPayload {
  const committedText = joinWords([...state.committed, ...state.open]);
  const liveText = joinWords(state.tail);

  if (!liveText) {
    return { committedLine: findSentenceAlignedTail(committedText, MAX_DISPLAY_CHARS), liveLine: '' };
  }
  return {
    committedLine: findSentenceAlignedTail(committedText, MAX_DISPLAY_CHARS),
    liveLine: findSentenceAlignedTail(liveText, Math.floor(MAX_DISPLAY_CHARS / 2)),
  };
}
