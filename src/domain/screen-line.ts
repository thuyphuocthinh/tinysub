import { getOverlapRatio } from './text-overlap';
import type { TranscriptCue } from './tinyasr.types';

/** Câu cũ trong lịch sử phải giống gần hết; câu vừa chốt thì chỉ cần giống một phần. */
const SAVED_MATCH = 0.6;
const FRESH_MATCH = 0.2;
const SAME_LINE_MATCH = 0.5;
const WIDE_CHAR_REGEX = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
const MAX_EXCERPT_LATIN = 44;
const MAX_EXCERPT_WIDE = 22;

function findBestMatch(
  cues: readonly TranscriptCue[],
  caption: string,
  minRatio: number,
): TranscriptCue | null {
  let best: TranscriptCue | null = null;
  let bestRatio = minRatio;
  for (const cue of cues) {
    const ratio = getOverlapRatio(caption, cue.text) ?? 0;
    // Bằng điểm thì lấy câu gần đây hơn.
    if (ratio < bestRatio) continue;
    best = cue;
    bestRatio = ratio;
  }
  return best;
}

/** Câu đang hiện đã nằm trong lịch sử chưa. */
export function findSavedLine(
  cues: readonly TranscriptCue[],
  caption: string,
): TranscriptCue | null {
  return findBestMatch(cues, caption, SAVED_MATCH);
}

/** Câu đã bấm ghim khi còn đang nói, chờ tới lúc được chốt vào lịch sử. */
export interface WaitingLine {
  readonly caption: string;
  /** Câu chốt lượt trước nhưng chữ không giống: dùng tới khi lượt sau cũng không giống. */
  readonly guess: TranscriptCue | null;
}

export function isSameLine(caption: string, other: string): boolean {
  return (getOverlapRatio(caption, other) ?? 0) >= SAME_LINE_MATCH;
}

/** Chữ của câu đang chờ lớn dần trên video: giữ bản mới nhất vì nó giống câu được chốt hơn. */
export function followCaption(line: WaitingLine, shown: string): WaitingLine {
  return isSameLine(line.caption, shown) ? { ...line, caption: shown } : line;
}

export interface WaitingLineResult {
  readonly cue: TranscriptCue | null;
  readonly line: WaitingLine;
}

/**
 * Tìm câu đang chờ trong các câu vừa chốt. Câu trước hay được chốt ngay sau khi câu sau vừa hiện,
 * nên không thấy chữ giống thì chờ thêm một lượt; vẫn không thấy tức là chữ lúc bấm đã bị sửa hẳn.
 */
export function settleWaitingLine(
  line: WaitingLine,
  fresh: readonly TranscriptCue[],
): WaitingLineResult {
  const matched = findBestMatch(fresh, line.caption, FRESH_MATCH);
  if (matched) return { cue: matched, line };
  if (line.guess) return { cue: line.guess, line };
  return { cue: null, line: { ...line, guess: fresh.at(-1) ?? null } };
}

/** Vài chữ đầu để người dùng nhận ra câu, không cắt giữa từ. */
export function toLineExcerpt(text: string): string {
  const clean = text.trim();
  const isWide = WIDE_CHAR_REGEX.test(clean);
  const max = isWide ? MAX_EXCERPT_WIDE : MAX_EXCERPT_LATIN;
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastSpace = isWide ? -1 : cut.lastIndexOf(' ');
  return `${(lastSpace > 0 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}
