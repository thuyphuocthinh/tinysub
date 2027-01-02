/** Luyện nói một câu: video chỉ phát khi người học bấm nghe. */
import type { TranscriptCue } from './tinyasr.types';

/** Tên kết nối giữa Side Panel, trang chạy nền và khung có video. */
export const PRACTICE_PORT = 'tinysub-practice';
export const PRACTICE_RATES = [0.75, 1] as const;
export type PracticeRate = (typeof PRACTICE_RATES)[number];

/** Mốc đầu câu có thể lệch tới 0,32 giây; thà nghe thừa một chút còn hơn mất âm đầu. */
const LEAD_IN_SEC = 0.4;
const TAIL_SEC = 0.3;

/** `idle`: video đứng yên chờ người học. */
export type PracticePhase = 'idle' | 'line';

export interface PracticePlan {
  readonly fromSec: number;
  readonly toSec: number;
  readonly rate: PracticeRate;
}

export type PracticeCommand =
  | { readonly type: 'play'; readonly plan: PracticePlan }
  | { readonly type: 'stop' }
  | { readonly type: 'rate'; readonly rate: PracticeRate };

/** `viewer`: người xem tự điều khiển video; `blocked`: trang không cho phát. */
export type PracticeEvent =
  | { readonly type: 'phase'; readonly phase: PracticePhase }
  | { readonly type: 'ended'; readonly reason: 'viewer' | 'blocked' };

export interface PracticeSpan {
  readonly text: string;
  readonly startSec: number;
  readonly endSec: number;
}

export interface CueNeighbours {
  readonly previous: TranscriptCue | null;
  readonly next: TranscriptCue | null;
}

/** Các đoạn của câu; câu ngắn hoặc lưu từ bản cũ thì chỉ có một đoạn là cả câu. */
export function listPracticeSpans(cue: TranscriptCue): readonly PracticeSpan[] {
  const { text, startSec, endSec, parts = [] } = cue;
  if (parts.length < 2) return [{ text, startSec, endSec }];
  const length = endSec - startSec;
  return parts.map((part) => ({
    text: part.text,
    startSec: startSec + part.from * length,
    endSec: startSec + part.to * length,
  }));
}

export function toPracticePlan(
  span: Pick<PracticeSpan, 'startSec' | 'endSec'>,
  rate: PracticeRate,
): PracticePlan {
  return { fromSec: Math.max(0, span.startSec - LEAD_IN_SEC), toSec: span.endSec + TAIL_SEC, rate };
}

/** Câu đang luyện có thể đã bị lọc mất khỏi danh sách, khi đó tìm theo mốc giờ. */
export function findNeighbours(
  cues: readonly TranscriptCue[],
  current: TranscriptCue,
): CueNeighbours {
  const playable = cues.filter((cue) => cue.seekable);
  const at = playable.findIndex((cue) => cue.id === current.id);
  if (at >= 0) return { previous: playable[at - 1] ?? null, next: playable[at + 1] ?? null };
  return {
    previous: playable.filter((cue) => cue.startSec < current.startSec).at(-1) ?? null,
    next: playable.find((cue) => cue.startSec > current.startSec) ?? null,
  };
}
