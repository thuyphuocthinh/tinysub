import { lowerFirst, type LinePiece, type WordSense } from './word-lookup';

/** Nghĩa tiếng Anh hợp với câu, chờ dịch sang tiếng Việt. */
export interface ChosenSense {
  readonly index: number;
  readonly glosses: readonly string[];
}

const MARKED = /["“「]\s*([^"“”「」]+?)\s*["”」]/g;
const QUOTES = /[「」『』"“”]/g;
const ASIDE = /\s*\([^)]*\)/g;
const GLOSS_BREAK = '; ';
/** Dịch hai cách nói là đủ hiểu; thêm nữa thì hay lạc. */
const TRANSLATED_GLOSSES = 2;
/** Từ một nửa số chữ trùng trở lên mới coi là cùng nghĩa với câu. */
const ENOUGH_SHARED = 0.5;
const COMMON = new Set(
  'to be a an the of in on at for with or and something someone it one oneself as by from up out'.split(' '),
);

/** Đánh dấu từ để bộ dịch chú ý tới nó; ngoặc có sẵn trong câu bị bỏ trước. */
export function markJapaneseWord(line: string, { start, text }: Pick<LinePiece, 'start' | 'text'>): string {
  const before = line.slice(0, start).replace(QUOTES, '');
  return `${before}「${text}」${line.slice(start + text.length).replace(QUOTES, '')}`;
}

/** "depressed" và "depressing" cùng về "depress". */
function toStem(word: string): string {
  return word.toLowerCase().replace(/(?:ing|ed|es|s|ly|d)$/, '').replace(/(.)\1$/, '$1');
}

function listStems(text: string): readonly string[] {
  return text
    .replace(ASIDE, ' ')
    .split(/[^A-Za-z]+/)
    .filter((word) => word && !COMMON.has(word.toLowerCase()))
    .map(toStem);
}

function shareOf(gloss: string, sentence: ReadonlySet<string>): number {
  const stems = listStems(gloss);
  return stems.length > 0 ? stems.filter((stem) => sentence.has(stem)).length / stems.length : 0;
}

/** Nghĩa nào có chữ xuất hiện trong bản dịch tiếng Anh của câu thì được chọn; không có thì lấy nghĩa đầu. */
export function chooseSense(senses: readonly WordSense[], englishLine: string): ChosenSense | null {
  const sentence = new Set(listStems(englishLine));
  const shares = senses.map(({ gloss }) => Math.max(...gloss.split(GLOSS_BREAK).map((part) => shareOf(part, sentence))));
  const best = Math.max(0, ...shares);
  const index = best >= ENOUGH_SHARED ? shares.indexOf(best) : 0;
  const chosen = senses[index];
  if (!chosen) return null;
  const parts = chosen.gloss.split(GLOSS_BREAK);
  const ordered = [...parts].sort((a, b) => Math.floor(shareOf(b, sentence)) - Math.floor(shareOf(a, sentence)));
  const glosses = ordered.slice(0, TRANSLATED_GLOSSES).map((part) => part.replace(ASIDE, '').trim());
  return { index, glosses: glosses.filter(Boolean) };
}

/**
 * Chữ tiếng Anh ứng với từ đang tra, lấy từ chỗ được đánh dấu trong bản dịch của câu.
 * Chỉ tin khi nó trùng với nghĩa đã chọn trong từ điển; không thì trả về null.
 */
export function confirmMarked(englishLine: string, chosen: ChosenSense | null, senses: readonly WordSense[]): string | null {
  const found = [...englishLine.matchAll(MARKED)];
  const marked = found.length === 1 ? (found[0]?.[1] ?? '') : '';
  const sense = chosen && senses[chosen.index];
  if (!marked || !sense) return null;
  const stems = new Set(listStems(marked));
  return sense.gloss.split(GLOSS_BREAK).some((part) => shareOf(part, stems) > 0) ? marked : null;
}

/** Gộp các bản dịch, bỏ chữ "để" mà bộ dịch hay thêm cho động từ. Bản dịch giữ nguyên chữ gốc thì bỏ luôn. */
export function joinTranslations(translations: readonly string[], sources: readonly string[] = []): string | null {
  const tidy = translations.map((text) => lowerFirst(text.trim().replace(/^để\s+/i, '').replace(/[.。]+$/, '')));
  const untranslated = new Set(sources.map((text) => text.toLowerCase()));
  return [...new Set(tidy.filter((text) => text && !untranslated.has(text.toLowerCase())))].join(GLOSS_BREAK) || null;
}
