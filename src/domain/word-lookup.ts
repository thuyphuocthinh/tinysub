import type { AppLocale, TinyAsrInputLanguage, TranslationTargetLanguage } from './tinyasr.types';

/** Một loại từ và các nghĩa tiếng Việt của nó. */
export type SenseGroup = readonly [pos: string, glosses: readonly string[]];

/** Một mục trong gói từ điển; tên trường ngắn vì lặp lại hơn trăm nghìn lần. */
export interface DictionaryEntry {
  readonly s?: readonly SenseGroup[];
  /** Từ gốc, khi đây là dạng chia như "went". */
  readonly b?: readonly string[];
}

export interface WordSense {
  readonly pos: string;
  readonly gloss: string;
}

export interface WordEntry {
  readonly headword: string;
  /** Cách đọc bằng kana, chỉ có ở từ tiếng Nhật viết chữ Hán. */
  readonly reading?: string;
  readonly senses: readonly WordSense[];
}

export interface LinePiece {
  readonly text: string;
  readonly start: number;
  readonly isWord: boolean;
}

const WORD = /\p{L}+(?:['’-]\p{L}+)*/gu;
const QUOTES = /["“”„«»]/g;
const MARKED = /["“”„«]\s*([^"“”„«»]+?)\s*["“”»]/g;
/** Dài hơn thì bộ dịch đã ôm luôn chữ bên cạnh. */
const MAX_MEANING_SYLLABLES = 4;
/** Dịch riêng từ thì không có chữ bên cạnh để ôm: "động vật không xương sống" vẫn đúng. */
const MAX_SINGLE_SYLLABLES = 6;
/** Đuôi bỏ đi và phần thêm lại để đoán từ gốc, khi từ điển không có sẵn dạng chia. */
const ENDINGS: readonly (readonly [string, string])[] = [
  ['ies', 'y'], ['es', ''], ['s', ''], ['ied', 'y'], ['ed', ''], ['ed', 'e'], ['ing', ''], ['ing', 'e'],
  ['ier', 'y'], ['iest', 'y'], ['er', ''], ['er', 'e'], ['est', ''], ['est', 'e'], ['ly', ''],
];
/** Chữ đệm đầu nghĩa, bỏ đi khi so hai nghĩa với nhau: "sự trễ" và "trễ" là một. */
const FILLER = /^(?:sự|cuộc|việc|tính|cái|con|những|các|một|đã|đang|được|bị|người) /;

/** Các tiếng có từ điển kèm sẵn. */
export type LookupLanguage = 'en' | 'ja';

/** Tiếng tra được của câu, hoặc `null` khi chưa có từ điển hay người xem không dùng tiếng Việt. */
export function resolveLookupLanguage(
  lang: TinyAsrInputLanguage,
  translateTo: TranslationTargetLanguage,
  locale: AppLocale,
): LookupLanguage | null {
  const readsVietnamese = translateTo === 'vi' || (translateTo === 'off' && locale === 'vi');
  return readsVietnamese && (lang === 'en' || lang === 'ja') ? lang : null;
}

/** Cắt câu thành từ và phần ở giữa; ghép lại thì đúng nguyên câu. */
export function splitLine(line: string): readonly LinePiece[] {
  const pieces: LinePiece[] = [];
  let end = 0;
  for (const { 0: text, index } of line.matchAll(WORD)) {
    if (index > end) pieces.push({ text: line.slice(end, index), start: end, isWord: false });
    pieces.push({ text, start: index, isWord: true });
    end = index + text.length;
  }
  if (end < line.length) pieces.push({ text: line.slice(end), start: end, isWord: false });
  return pieces;
}

export interface HeadwordGuesses {
  readonly exact: readonly string[];
  /** Đoán bằng cách bỏ đuôi; chỉ đáng tin khi từ đoán ra có nghĩa riêng. */
  readonly stems: readonly string[];
}

export function guessHeadwords(word: string): HeadwordGuesses {
  const plain = word.toLowerCase().replaceAll('’', "'");
  const base = plain.replace(/'(?:s|re|ve|ll|d|m)$/, '');
  const exact = new Set([plain, base]);
  const stems: string[] = [];
  for (const [ending, added] of ENDINGS) {
    if (!base.endsWith(ending) || base.length - ending.length < 2) continue;
    const stem = base.slice(0, -ending.length);
    stems.push(stem + added);
    if (added === '' && /([b-df-hj-np-tv-z])\1$/.test(stem)) stems.push(stem.slice(0, -1));
  }
  return { exact: [...exact], stems: [...new Set(stems)] };
}

/** Dạng chia không phải của động từ: số nhiều, so sánh, trạng từ. */
const NOT_VERB_FORM = /(?:s|er|est|ly)$|^(?:men|women|feet|teeth|mice|geese|people|children)$/i;

/** "left", "looked" là động từ, nên nghĩa động từ của từ gốc đứng trước nghĩa danh từ. */
export function putVerbsFirst(word: string, groups: readonly SenseGroup[]): readonly SenseGroup[] {
  if (NOT_VERB_FORM.test(word)) return groups;
  return [...groups.filter(([pos]) => pos === 'verb'), ...groups.filter(([pos]) => pos !== 'verb')];
}

/** Đặt từ vào ngoặc kép để tìm lại nó trong bản dịch; ngoặc có sẵn trong câu bị bỏ trước. */
export function markWord(line: string, piece: Pick<LinePiece, 'text' | 'start'>): string {
  const before = line.slice(0, piece.start).replace(QUOTES, '');
  const after = line.slice(piece.start + piece.text.length).replace(QUOTES, '');
  return `${before}"${piece.text}"${after}`;
}

function simplify(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function contains(text: string, part: string): boolean {
  return part !== '' && ` ${text} `.includes(` ${part} `);
}

function countSyllables(text: string): number {
  return simplify(text).split(' ').length;
}

/** Viết thường chữ đầu câu dịch, trừ tên riêng và chữ viết tắt: "Trung Quốc", "TV". */
export function lowerFirst(text: string): string {
  const rest = text.slice(1);
  return rest === rest.toLowerCase() ? text.charAt(0).toLowerCase() + rest : text;
}

function tidyMeaning(text: string): string {
  const trimmed = text.replace(QUOTES, '').replace(/^[\s.,;:!?]+|[\s.,;:!?]+$/g, '');
  return lowerFirst(trimmed);
}

/**
 * Nghĩa trong câu: lấy chữ nằm trong ngoặc của bản dịch cả câu, không dùng được thì lấy bản dịch riêng
 * của từ. Trả về null khi cả hai đều không cho biết gì.
 */
export function pickMeaning(word: string, markedLine: string, alone: string): string | null {
  const sources = [simplify(word), simplify(word.replace(/['’]s$/i, ''))];
  const single = tidyMeaning(alone);
  const usable = (text: string): boolean => simplify(text) !== '' && !sources.includes(simplify(text));
  const found = [...markedLine.matchAll(MARKED)];
  const inLine = found.length === 1 ? tidyMeaning(found[0]?.[1] ?? '') : '';
  const extra = countSyllables(inLine) - countSyllables(single);
  const swallowedNeighbour = extra >= 2 && contains(simplify(inLine), simplify(single));
  if (usable(inLine) && countSyllables(inLine) <= MAX_MEANING_SYLLABLES && !swallowedNeighbour) return inLine;
  return usable(single) && countSyllables(single) <= MAX_SINGLE_SYLLABLES ? single : null;
}

function sharesMeaning(gloss: string, meaning: string): boolean {
  const wanted = simplify(meaning).replace(FILLER, '');
  return gloss
    .replace(/\([^)]*\)/g, ' ')
    .split(/[,;.]/)
    .map((part) => simplify(part).replace(FILLER, ''))
    .some((part) => part === wanted || contains(part, wanted) || (countSyllables(part) > 1 && contains(wanted, part)));
}

/** Tiếng quá thường gặp: có chung cũng không nói lên là cùng nghĩa. */
const COMMON_SYLLABLES = new Set(
  'sự cuộc việc tính cái con những các một đã đang được bị người của và cho có là không với trong này đó làm ở để từ'.split(' '),
);

/** "rời khỏi" và "bỏ đi, rời đi" không trùng nhau nhưng có chung tiếng "rời". */
function sharesSyllable(gloss: string, meaning: string): boolean {
  const wanted = simplify(meaning).split(' ').filter((syllable) => !COMMON_SYLLABLES.has(syllable));
  const text = simplify(gloss.replace(/\([^)]*\)/g, ' '));
  return wanted.some((syllable) => contains(text, syllable));
}

/** Nghĩa khớp với câu đang xem đứng đầu, rồi tới nghĩa gần; còn lại giữ thứ tự của từ điển. */
export function orderSenses(senses: readonly WordSense[], meaning: string | null): readonly WordSense[] {
  if (!meaning) return senses;
  const closeness = ({ gloss }: WordSense): number => {
    if (sharesMeaning(gloss, meaning)) return 2;
    return sharesSyllable(gloss, meaning) ? 1 : 0;
  };
  return [...senses].sort((a, b) => closeness(b) - closeness(a));
}
