/** Chia một câu dài thành các dòng đều nhau, thay vì nhồi đầy dòng đầu rồi để sót một hai từ. */
import type { TinyAsrWord } from './tinyasr.types';
import { joinWords } from './transcript.store';

export interface LineLimits {
  readonly maxChars: number;
  readonly maxSec: number;
}

const CLAUSE_END_REGEX = /[,;:.!?、，；：。？！]$/;
const PAUSE_SEC = 0.25;
const SHORT_SEC = 1;
/** Cắt giữa cụm từ thì khó đọc hơn là hai dòng hơi lệch nhau. */
const MID_PHRASE_COST = 0.25;
const SHORT_COST = 0.5;

interface Line {
  readonly cost: number;
  readonly from: number;
}

function durationOf(words: readonly TinyAsrWord[]): number {
  const start = words[0]?.start;
  const end = words.at(-1)?.end;
  return start === undefined || end === undefined ? 0 : Math.max(0, end - start);
}

function isNaturalBreak(last: TinyAsrWord, next: TinyAsrWord | undefined): boolean {
  if (!next || CLAUSE_END_REGEX.test(last.text)) return true;
  return last.end !== undefined && next.start !== undefined && next.start - last.end >= PAUSE_SEC;
}

/** `null`: dài quá giới hạn. Một từ đứng riêng thì luôn được, vì không cắt nhỏ hơn được nữa. */
function costOf(
  words: readonly TinyAsrWord[],
  next: TinyAsrWord | undefined,
  limits: LineLimits,
): number | null {
  const seconds = durationOf(words);
  const fill = Math.max(joinWords(words).length / limits.maxChars, seconds / limits.maxSec);
  if (fill > 1 && words.length > 1) return null;
  const last = words.at(-1);
  const breakCost = last && !isNaturalBreak(last, next) ? MID_PHRASE_COST : 0;
  const shortCost = seconds > 0 && seconds < SHORT_SEC ? SHORT_COST : 0;
  return Math.max(0, 1 - fill) ** 2 + breakCost + shortCost;
}

/** Tìm cách chia có tổng điểm phạt nhỏ nhất, xét dần từ đầu câu tới từng từ. */
export function packLines(
  words: readonly TinyAsrWord[],
  limits: LineLimits,
): readonly (readonly TinyAsrWord[])[] {
  const best: Line[] = [{ cost: 0, from: 0 }];
  for (let to = 1; to <= words.length; to += 1) {
    let choice: Line = { cost: Infinity, from: to - 1 };
    for (let from = to - 1; from >= 0; from -= 1) {
      const cost = costOf(words.slice(from, to), words[to], limits);
      if (cost === null) break;
      const total = (best[from]?.cost ?? 0) + cost;
      if (total < choice.cost) choice = { cost: total, from };
    }
    best.push(choice);
  }
  const lines: (readonly TinyAsrWord[])[] = [];
  for (let to = words.length; to > 0; ) {
    const from = best[to]?.from ?? 0;
    lines.unshift(words.slice(from, to));
    to = from;
  }
  return lines;
}
