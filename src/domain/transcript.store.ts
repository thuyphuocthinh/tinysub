import type { TinyAsrStreamEvent, TinyAsrWord } from './tinyasr.types';

/** Tiếng Nhật, Trung: ASR đôi khi thêm một dấu chấm Latin ngay sau dấu hết câu. */
const STRAY_PERIOD_REGEX = /([。？！])\s*\.(?!\.)/g;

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
  return parts.join('').replace(/\s+/g, ' ').replace(STRAY_PERIOD_REGEX, '$1').trim();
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
