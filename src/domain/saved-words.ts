import { foldForSearch } from './transcript-search';

export const SAVED_WORDS_STORAGE_KEY = 'tinysub_saved_words';
export const MAX_SAVED_WORDS = 1_000;
export const MAX_EXAMPLES = 3;

/** Một lần gặp từ: câu chứa nó và nghĩa của nó trong câu đó. */
export interface WordExample {
  readonly line: string;
  /** Chữ đúng như trong câu và vị trí của nó, để tô đậm khi xem lại. */
  readonly word: string;
  readonly start: number;
  readonly translation: string;
  /** Rỗng khi máy không đoán được nghĩa trong câu. */
  readonly meaning: string;
  readonly title: string;
  readonly startSec: number;
}

export interface SavedWord {
  readonly headword: string;
  readonly senses: readonly string[];
  /** Câu mới nhất đứng đầu. */
  readonly examples: readonly WordExample[];
  readonly savedAt: number;
}

export interface WordToSave {
  readonly headword: string;
  readonly senses: readonly string[];
  readonly example: WordExample;
}

function readText(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function readNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function readList(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : [];
}

function normalizeExample(value: unknown): WordExample | null {
  if (typeof value !== 'object' || value === null) return null;
  const raw = value as Partial<Record<keyof WordExample, unknown>>;
  const line = readText(raw.line);
  if (!line) return null;
  return {
    line,
    word: readText(raw.word),
    start: readNumber(raw.start),
    translation: readText(raw.translation),
    meaning: readText(raw.meaning),
    title: readText(raw.title),
    startSec: readNumber(raw.startSec),
  };
}

/** Mục hỏng bị bỏ riêng, không kéo theo cả danh sách. */
export function normalizeSavedWords(value: unknown): readonly SavedWord[] {
  return readList(value).flatMap((item): readonly SavedWord[] => {
    if (typeof item !== 'object' || item === null) return [];
    const raw = item as Partial<Record<keyof SavedWord, unknown>>;
    const headword = readText(raw.headword);
    const examples = readList(raw.examples).flatMap((example) => normalizeExample(example) ?? []);
    if (!headword || examples.length === 0) return [];
    const senses = readList(raw.senses).map(readText).filter(Boolean);
    return [{ headword, senses, examples, savedAt: readNumber(raw.savedAt) }];
  });
}

export function findSavedWord(words: readonly SavedWord[], headword: string): SavedWord | undefined {
  return words.find((word) => word.headword === headword);
}

export function hasExample(word: SavedWord | undefined, line: string): boolean {
  return word?.examples.some((example) => example.line === line) ?? false;
}

/** Trả về null khi kho đã đầy; từ đã có sẵn thì vẫn thêm câu được. */
export function saveWord(
  words: readonly SavedWord[],
  { headword, senses, example }: WordToSave,
  now: number,
): readonly SavedWord[] | null {
  const known = findSavedWord(words, headword);
  if (!known && words.length >= MAX_SAVED_WORDS) return null;
  const older = (known?.examples ?? []).filter(({ line }) => line !== example.line);
  const examples = [example, ...older].slice(0, MAX_EXAMPLES);
  const saved = { headword, senses: senses.length > 0 ? senses : (known?.senses ?? []), examples, savedAt: now };
  return [saved, ...words.filter((word) => word !== known)];
}

/** Bỏ lưu từ khung nghĩa chỉ gỡ câu đang xem; hết câu thì gỡ luôn từ. */
export function removeExample(words: readonly SavedWord[], headword: string, line: string): readonly SavedWord[] {
  return words.flatMap((word) => {
    if (word.headword !== headword) return [word];
    const examples = word.examples.filter((example) => example.line !== line);
    return examples.length > 0 ? [{ ...word, examples }] : [];
  });
}

/** Đưa từ vừa xóa về đúng chỗ cũ; trong lúc đó đã lưu lại từ này thì giữ bản mới. */
export function restoreWord(words: readonly SavedWord[], removed: SavedWord): readonly SavedWord[] {
  if (findSavedWord(words, removed.headword)) return words;
  return [...words, removed].sort((a, b) => b.savedAt - a.savedAt);
}

/** Nghĩa trong các câu đã lưu, không lặp lại. */
export function listMeanings({ examples }: SavedWord): readonly string[] {
  return [...new Set(examples.map(({ meaning }) => meaning).filter(Boolean))];
}

export function searchSavedWords(words: readonly SavedWord[], query: string): readonly SavedWord[] {
  const needle = foldForSearch(query);
  if (!needle) return words;
  return words.filter(({ headword, senses, examples }) =>
    [headword, ...senses, ...examples.flatMap(({ line, translation, meaning }) => [line, translation, meaning])].some(
      (text) => foldForSearch(text).includes(needle),
    ),
  );
}

/** Cắt câu thành phần trước, từ và phần sau; vị trí không khớp thì không tô gì. */
export function splitAtWord({ line, word, start }: WordExample): readonly [before: string, word: string, after: string] {
  if (!word || !line.startsWith(word, start)) return [line, '', ''];
  return [line.slice(0, start), word, line.slice(start + word.length)];
}
