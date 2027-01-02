import { describe, expect, it } from 'vitest';
import {
  findSavedWord,
  hasExample,
  listMeanings,
  MAX_SAVED_WORDS,
  normalizeSavedWords,
  removeExample,
  removeWord,
  restoreWord,
  saveWord,
  searchSavedWords,
  splitAtWord,
  type SavedWord,
  type WordIdentity,
  type WordToSave,
} from '../saved-words';
import { exportWordsToAnki, exportWordsToCsv, exportWordsToSheet, type SavedWordLabels } from '../saved-words-export';

const toSave = (headword: string, line: string, meaning = 'nghĩa'): WordToSave => ({
  lang: 'en',
  headword,
  reading: '',
  senses: ['Đập (ngăn nước).'],
  example: { line, word: headword, start: line.indexOf(headword), translation: `dịch ${line}`, meaning, title: 'Phim', startSec: 65 },
});
const toSaveJapanese = (headword: string, reading: string, line: string, meaning: string): WordToSave => ({
  ...toSave(headword, line, meaning),
  lang: 'ja',
  reading,
  senses: ['spicy; hot'],
});
const DAM: WordIdentity = { lang: 'en', headword: 'dam', reading: '' };
const save = (words: readonly SavedWord[], word: WordToSave, now: number): readonly SavedWord[] => {
  const next = saveWord(words, word, now);
  if (!next) throw new Error('full');
  return next;
};
const LABELS: SavedWordLabels = {
  title: 'Từ đã lưu', count: '1 từ', word: 'Từ', reading: 'Cách đọc', meaning: 'Nghĩa', dictionary: 'Từ điển',
  line: 'Câu gốc', translation: 'Bản dịch', video: 'Video', source: (dictionaries) => `Nguồn: ${dictionaries}`,
};

describe('domain/saved-words', () => {
  it('keeps one entry per word with its 3 latest lines, newest word first', () => {
    let words: readonly SavedWord[] = [];
    for (const [index, line] of ['a dam', 'b dam', 'c dam', 'd dam'].entries()) words = save(words, toSave('dam', line), index);
    words = save(words, toSave('win', 'I win'), 9);
    words = save(words, toSave('win', 'I win'), 10);
    expect(words.map(({ headword }) => headword)).toEqual(['win', 'dam']);
    expect(words[0]?.examples).toHaveLength(1);
    expect(words[1]?.examples.map(({ line }) => line)).toEqual(['d dam', 'c dam', 'b dam']);
  });

  it('removes only the line being looked at, then the word with its last line', () => {
    const two = save(save([], toSave('dam', 'a dam'), 1), toSave('dam', 'b dam'), 2);
    const one = removeExample(two, DAM, 'b dam');
    expect(hasExample(findSavedWord(one, DAM), 'a dam')).toBe(true);
    expect(removeExample(one, DAM, 'a dam')).toEqual([]);
  });

  it('refuses a new word when full, but never drops an old one', () => {
    const full = Array.from({ length: MAX_SAVED_WORDS }, (_, n) => ({ ...toSave(`w${n}`, 'x'), examples: [toSave(`w${n}`, 'x').example], savedAt: n }));
    expect(saveWord(full, toSave('new', 'new line'), 1)).toBeNull();
    expect(saveWord(full, toSave('w5', 'other w5'), 1)).toHaveLength(MAX_SAVED_WORDS);
  });

  it('puts a deleted word back where it was, unless it was saved again', () => {
    const ordered = [3, 2, 1].flatMap((n) => save([], toSave(`w${n}`, `w${n}`), n));
    const [first, middle, last] = ordered;
    if (!first || !middle || !last) throw new Error('missing');
    expect(restoreWord([first, last], middle)).toEqual(ordered);
    expect(restoreWord(ordered, middle)).toBe(ordered);
  });

  it('drops damaged entries without losing the rest', () => {
    const good = save([], toSave('dam', 'a dam'), 1);
    expect(normalizeSavedWords([null, 3, { headword: 'x' }, { headword: 'y', examples: [{}] }, ...good])).toEqual(good);
    expect(normalizeSavedWords('broken')).toEqual([]);
  });

  it('reads words saved before Japanese existed as English', () => {
    const { lang, reading, ...old } = save([], toSave('dam', 'a dam'), 1)[0] ?? { lang: '', reading: '' };
    expect([lang, reading]).toEqual(['en', '']);
    expect(normalizeSavedWords([old])).toEqual([{ ...old, lang: 'en', reading: '' }]);
  });

  it('keeps the same writing apart when the reading or the language differs', () => {
    const spicy = toSaveJapanese('辛い', 'からい', 'このカレーは辛い', 'cay');
    const painful = toSaveJapanese('辛い', 'つらい', '毎日が辛い', 'khổ');
    let words = save(save([], spicy, 1), painful, 2);
    words = save(save(words, toSave('TV', 'TV'), 3), toSaveJapanese('TV', '', 'TV', 'tivi'), 4);
    expect(words).toHaveLength(4);
    expect(findSavedWord(words, spicy)?.examples[0]?.meaning).toBe('cay');
    expect(removeWord(words, painful).map(({ reading }) => reading)).toEqual(['', '', 'からい']);
    expect(searchSavedWords(words, 'つらい')).toHaveLength(1);
  });

  it('finds words by meaning without accents and by line', () => {
    const words = save(save([], toSave('dam', 'look after the dam', 'con đập'), 1), toSave('win', 'I win', 'thắng'), 2);
    expect(searchSavedWords(words, 'con dap').map(({ headword }) => headword)).toEqual(['dam']);
    expect(searchSavedWords(words, 'look after')).toHaveLength(1);
    expect(searchSavedWords(words, ' ')).toBe(words);
  });

  it('marks the word in its line, and nothing when the position is off', () => {
    const { example } = toSave('dam', 'The dam.');
    expect(splitAtWord(example)).toEqual(['The ', 'dam', '.']);
    expect(splitAtWord({ ...example, start: 1 })).toEqual(['The dam.', '', '']);
  });
});

describe('domain/saved-words-export', () => {
  const words = save(save([], toSave('dam', 'The "dam", b', 'đập'), 1), toSave('dam', 'a dam', 'con đập'), 2);

  it('writes a CSV that Excel reads as Vietnamese, one row per word', () => {
    const csv = exportWordsToCsv(words, LABELS);
    expect(csv.startsWith('\uFEFF"Từ","Nghĩa"')).toBe(true);
    expect(csv).toContain('"dam","con đập; đập","a dam\nThe ""dam"", b"');
    expect(csv.match(/\r\n/g)).toHaveLength(2);
  });

  it('never lets a line or video title run as a spreadsheet formula', () => {
    const risky = { ...toSave('dam', '=HYPERLINK("x") dam'), headword: 'dam' };
    expect(exportWordsToCsv(save([], risky, 1), LABELS)).toContain(`"'=HYPERLINK(""x"") dam"`);
  });

  it('writes a page that runs nothing and credits the dictionary', () => {
    const page = exportWordsToSheet(save([], toSave('dam', '<script>x</script> dam'), 1), 'vi', LABELS);
    expect(page).not.toMatch(/<script|https?:/);
    expect(page).toContain('&lt;/script&gt; <b>dam</b>');
    expect(page).toContain('CC BY-SA 4.0');
  });

  it('writes an Anki file that needs no setup: deck, pronunciation and example lines', () => {
    const file = exportWordsToAnki(words);
    const [separator, html, deck, row] = file.split('\n');
    expect([separator, html, deck]).toEqual(['#separator:Tab', '#html:true', '#deck column:3']);
    expect(row?.split('\t')).toHaveLength(3);
    expect(row).toContain('"dam [anki:tts lang=en_US]dam[/anki:tts]"');
    expect(row).toContain('a <b>dam</b><br><i>dịch a dam</i>');
    expect(row).toContain('The &quot;<b>dam</b>&quot;, b');
    expect(file).not.toContain('#columns');
  });

  it('adds the reading and the right source for Japanese words', () => {
    const japanese = save([], toSaveJapanese('辛い', 'からい', 'このカレーは辛い', 'cay'), 1);
    const mixed = [...japanese, ...words];
    expect(exportWordsToCsv(words, LABELS)).not.toContain('Cách đọc');
    expect(exportWordsToCsv(mixed, LABELS)).toContain('"辛い","からい","cay"');
    expect(exportWordsToCsv(mixed, LABELS)).toContain('"dam","","con đập; đập"');
    const page = exportWordsToSheet(japanese, 'vi', LABELS);
    expect(page).toContain('<div lang="ja">辛い<div class="reading">からい</div></div>');
    expect(page).toContain('JMdict');
    expect(page).not.toContain('Wiktionary');
  });

  it('gives Anki one card per reading, spoken in Japanese', () => {
    const readings = ['からい', 'つらい'].flatMap((reading) => save([], toSaveJapanese('辛い', reading, '辛い', 'x'), 1));
    const fronts = exportWordsToAnki(readings).split('\n').slice(3, 5).map((row) => row.split('\t')[0]);
    expect(fronts).toEqual([
      '"辛い [anki:tts lang=ja_JP]からい[/anki:tts]"',
      '"辛い [anki:tts lang=ja_JP]つらい[/anki:tts]"',
    ]);
    expect(exportWordsToAnki(readings)).toContain('"からい<br><br><b>x</b>');
  });

  it('keeps meanings distinct', () => {
    expect(listMeanings(save(words, toSave('dam', 'z dam', 'đập'), 3)[0] ?? words[0] ?? { lang: 'en', headword: '', reading: '', senses: [], examples: [], savedAt: 0 })).toEqual(['đập', 'con đập']);
  });
});
