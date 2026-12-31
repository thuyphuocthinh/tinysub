import type { TinyAsrWord } from './tinyasr.types';
import { joinWords } from './transcript.store';

/** Chữ viết liền không có khoảng trắng: ASR trả cả câu thành một "từ" nên phải tự tách. */
const UNSPACED_REGEX = /[\u3040-\u30ff\u3400-\u9fff\u0e00-\u0e7f]/;
const HAS_CONTENT_REGEX = /[\p{L}\p{N}]/u;
const NON_CONTENT_REGEX = /[^\p{L}\p{N}]+/gu;
const SENTENCE_END_REGEX = /[.!?。？！]["'”’」』)]*$/;
const NOT_SENTENCE_END_REGEX =
  /(?:\.{2,}|…|\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc|e\.g|i\.e)\.)$/i;
const TRAILING_PUNCT_REGEX = /[\s.,;:!?…。、，；：？！]+$/;

function splitUnspaced(word: TinyAsrWord, segmenter: Intl.Segmenter): readonly TinyAsrWord[] {
  const pieces: TinyAsrWord[] = [];
  for (const { segment } of segmenter.segment(word.text)) {
    const previous = pieces.at(-1);
    if (previous && !HAS_CONTENT_REGEX.test(segment)) {
      pieces[pieces.length - 1] = { ...previous, text: previous.text + segment };
    } else {
      pieces.push({ text: segment, join: pieces.length > 0 || word.join === true });
    }
  }
  return pieces;
}

/** Đưa về đơn vị "từ" thống nhất cho mọi ngôn ngữ; dấu câu luôn dính vào từ đứng trước. */
export function toCaptionTokens(
  words: readonly TinyAsrWord[],
  lang: string,
): readonly TinyAsrWord[] {
  const segmenter = new Intl.Segmenter(lang, { granularity: 'word' });
  const tokens: TinyAsrWord[] = [];
  for (const word of words) {
    const previous = tokens.at(-1);
    if (previous && !HAS_CONTENT_REGEX.test(word.text)) {
      tokens[tokens.length - 1] = { ...previous, text: previous.text + word.text.trim() };
    } else if (UNSPACED_REGEX.test(word.text)) {
      tokens.push(...splitUnspaced(word, segmenter));
    } else if (word.text.trim()) {
      tokens.push(word);
    }
  }
  return tokens;
}

export function isSentenceEnd(token: TinyAsrWord): boolean {
  return SENTENCE_END_REGEX.test(token.text) && !NOT_SENTENCE_END_REGEX.test(token.text);
}

/** So hai từ mà bỏ qua dấu câu và hoa thường, vì ASR hay sửa hai thứ này. */
export function isSameToken(a: TinyAsrWord | undefined, b: TinyAsrWord | undefined): boolean {
  if (!a || !b) return false;
  const normalize = (text: string): string => text.toLowerCase().replace(NON_CONTENT_REGEX, '');
  return normalize(a.text) === normalize(b.text);
}

/** ASR luôn chấm câu tạm ở cuối phần đang đoán; dấu đó chưa phải là hết câu. */
export function stripTrailingPunctuation(tokens: readonly TinyAsrWord[]): readonly TinyAsrWord[] {
  const last = tokens.at(-1);
  if (!last) return tokens;
  const text = last.text.replace(TRAILING_PUNCT_REGEX, '');
  return text ? [...tokens.slice(0, -1), { ...last, text }] : tokens.slice(0, -1);
}

/** Dấu chấm mà từ sau viết thường thì chỉ là ASR đoán nhầm chỗ hết câu ("letter. even in"). */
export function dropFalseStops(tokens: readonly TinyAsrWord[]): readonly TinyAsrWord[] {
  return tokens.map((token, index) => {
    const next = tokens[index + 1];
    if (!next || !/^\p{Ll}/u.test(next.text) || !isSentenceEnd(token)) return token;
    return { ...token, text: token.text.replace(/\.$/, '') };
  });
}

export function joinTokens(tokens: readonly TinyAsrWord[]): string {
  return joinWords(tokens);
}

/** Phần vừa được chốt thêm; `null` nếu lịch sử bị viết lại nên không thể nối tiếp. */
export function getCommittedGrowth(
  previous: readonly TinyAsrWord[],
  next: readonly TinyAsrWord[],
): readonly TinyAsrWord[] | null {
  if (next === previous) return [];
  const isContinuation =
    next.length >= previous.length && next[previous.length - 1] === previous.at(-1);
  return isContinuation ? next.slice(previous.length) : null;
}
