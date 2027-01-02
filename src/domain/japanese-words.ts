import { guessBaseForms, type BaseForm } from './japanese-forms';
import type { LinePiece } from './word-lookup';

/** Một cách viết trong từ điển trỏ tới mục của nó. Điểm càng cao thì càng hay gặp. */
export interface JapaneseRef {
  readonly score: number;
  /** Các kiểu chia mà mục này nhận. */
  readonly conjugations: string;
  /** Điểm cộng khi đứng sau số, như 人 trong 3人. */
  readonly afterNumber: number;
  /** Chủ yếu đi kèm từ khác, hiếm khi đứng riêng. */
  readonly isAttached: boolean;
  readonly shard: number;
  readonly index: number;
}

export type RefTable = ReadonlyMap<string, readonly JapaneseRef[]>;

export interface FoundJapaneseWord {
  readonly piece: LinePiece;
  /** `null` khi từ điển không có. */
  readonly match: { readonly base: string; readonly ref: JapaneseRef } | null;
}

interface Span {
  readonly start: number;
  readonly end: number;
  readonly text: string;
  readonly forms: readonly BaseForm[];
}

export interface WordSearch {
  readonly line: string;
  readonly position: number;
  readonly pieces: readonly LinePiece[];
  /** Đoạn dài đứng trước. */
  readonly spans: ReadonlyMap<number, readonly Span[]>;
  /** Mọi cách viết cần hỏi từ điển. */
  readonly terms: ReadonlySet<string>;
}

/** Bấm vào giữa một từ chia thì từ đó bắt đầu ở trước. Đo: lùi 2 mảnh đúng gần bằng đọc cả câu. */
const PIECES_BACK = 2;
/** Đuôi chia toàn hiragana thì lùi tiếp tới chữ Hán: 食|べら|れ|なか|っ|た. */
const MAX_PIECES_BACK = 8;
const MAX_WORD_LENGTH = 14;
const KEPT_AS_IS = 1.5;
const ATTACHED_PENALTY = 2;
/** Từ viết thông dụng, không bị trừ điểm. */
const COMMON_SCORE = 4;
const BREAK = /[\s\p{P}\p{S}]/u;
const HIRAGANA = /^[\p{sc=Hiragana}ー]+$/u;
const SINGLE_KATAKANA = /^[\p{sc=Katakana}ー]$/u;
const PARTICLE = /^[はがをにのともでへやかねよな]$/;
/** Chrome có lúc dính trợ từ vào đầu từ sau: "の森". */
const GLUED_PARTICLE = /^[はがをにのとも]\p{sc=Han}/u;
const NUMBER = /[0-9０-９一二三四五六七八九十百千万何数]$/;

let segmenter: Intl.Segmenter | null = null;

/** Tiếng Nhật viết liền nên dùng bộ tách từ có sẵn của Chrome. Dạng chia bị cắt vụn, lúc bấm mới ghép lại. */
export function splitJapaneseLine(line: string): readonly LinePiece[] {
  segmenter ??= new Intl.Segmenter('ja', { granularity: 'word' });
  return [...segmenter.segment(line)].flatMap(({ segment, index, isWordLike }) => {
    const isWord = isWordLike === true;
    if (!GLUED_PARTICLE.test(segment)) return [{ text: segment, start: index, isWord }];
    return [{ text: segment.charAt(0), start: index, isWord }, { text: segment.slice(1), start: index + 1, isWord }];
  });
}

const endOf = (piece: LinePiece): number => piece.start + piece.text.length;

function listSpans(line: string, piece: LinePiece, ends: ReadonlySet<number>): readonly Span[] {
  const spans: Span[] = [];
  for (let end = piece.start + 1; end <= Math.min(line.length, piece.start + MAX_WORD_LENGTH); end += 1) {
    if (BREAK.test(line.charAt(end - 1))) break;
    const text = line.slice(piece.start, end);
    // Chrome có lúc dính trợ từ vào từ: "他の". Phần còn lại toàn hiragana thì được tách ra.
    const rest = line.slice(end, endOf(piece));
    if (!ends.has(end) && (HIRAGANA.test(text) || (rest && !HIRAGANA.test(rest)))) continue;
    spans.unshift({ start: piece.start, end, text, forms: guessBaseForms(text) });
  }
  return spans;
}

function findFirstPiece(all: readonly LinePiece[], pressed: number): number {
  let first = pressed;
  while (all[first - 1]?.isWord && pressed - first < MAX_PIECES_BACK) {
    const inEnding = HIRAGANA.test(all[first]?.text ?? '');
    if (pressed - first >= PIECES_BACK && !inEnding) break;
    first -= 1;
  }
  return first;
}

export function planWordSearch(line: string, position: number): WordSearch | null {
  const all = splitJapaneseLine(line);
  const pressed = all.findIndex((piece) => piece.start <= position && position < endOf(piece));
  if (pressed < 0) return null;
  const pieces = all.slice(findFirstPiece(all, pressed), pressed + 1);
  const ends = new Set(all.map(endOf));
  const spans = new Map(pieces.map((piece) => [piece.start, listSpans(line, piece, ends)]));
  const terms = new Set([...spans.values()].flat().flatMap(({ forms }) => forms.map(({ text }) => text)));
  return { line, position, pieces, spans, terms };
}

interface Scored {
  readonly base: string;
  readonly ref: JapaneseRef;
  readonly score: number;
}

function scoreRef(ref: JapaneseRef, form: BaseForm, afterNumber: boolean): number {
  const counter = afterNumber ? ref.afterNumber : 0;
  const attached = !afterNumber && ref.isAttached ? -ATTACHED_PENALTY : 0;
  // Cùng điểm thì từ gốc ngắn hơn đáng tin hơn.
  const shape = form.conjugation === '' ? KEPT_AS_IS : -form.text.length / 100;
  return ref.score + counter + attached + shape;
}

function pickRef(span: Span, table: RefTable, afterNumber: boolean): Scored | null {
  let best: Scored | null = null;
  for (const form of span.forms) {
    for (const ref of table.get(form.text) ?? []) {
      if (form.conjugation !== '' && !ref.conjugations.includes(form.conjugation)) continue;
      const score = scoreRef(ref, form, afterNumber);
      if (!best || score > best.score) best = { base: form.text, ref, score };
    }
  }
  return best;
}

/** Đoạn dài toàn hiragana rất dễ trùng ngẫu nhiên với từ hiếm: "はいい" không phải một từ. */
function isBelievable(span: Span, piece: LinePiece, { score }: Scored): boolean {
  // Một chữ katakana lẻ là mảnh vụn của tên riêng.
  if (SINGLE_KATAKANA.test(span.text)) return false;
  if (span.text.length > piece.text.length && PARTICLE.test(piece.text)) return score >= COMMON_SCORE;
  return !HIRAGANA.test(span.text) || span.text.length <= 3 || score >= 1;
}

function findLongest(search: WordSearch, piece: LinePiece, table: RefTable): FoundJapaneseWord {
  const afterNumber = NUMBER.test(search.line.slice(0, piece.start));
  for (const span of search.spans.get(piece.start) ?? []) {
    const match = pickRef(span, table, afterNumber);
    if (match && isBelievable(span, piece, match)) {
      return { piece: { text: span.text, start: span.start, isWord: true }, match };
    }
  }
  return { piece, match: null };
}

/** Cắt lại từ đầu đoạn đang xét, mỗi lần lấy từ dài nhất, tới khi trúng chỗ được bấm. */
export function pickJapaneseWord(search: WordSearch, table: RefTable): FoundJapaneseWord | null {
  let next = 0;
  for (const piece of search.pieces) {
    if (piece.start < next) continue;
    const found = findLongest(search, piece, table);
    next = endOf(found.piece);
    if (search.position < next) return found;
  }
  return null;
}
