import { describe, expect, it } from 'vitest';
import { guessBaseForms } from '../japanese-forms';
import { chooseSense, confirmMarked, joinTranslations, markJapaneseWord } from '../japanese-meaning';
import { pickJapaneseWord, planWordSearch, splitJapaneseLine, type JapaneseRef, type RefTable } from '../japanese-words';

const ref = (index: number, change: Partial<JapaneseRef> = {}): JapaneseRef => ({
  score: 4, conjugations: '', afterNumber: 0, isAttached: false, shard: 0, index, ...change,
});

const TABLE: RefTable = new Map<string, readonly JapaneseRef[]>([
  ['食べる', [ref(1, { conjugations: '1' })]],
  ['分かる', [ref(2, { conjugations: '5' })]],
  ['分', [ref(3, { afterNumber: 2 })]],
  ['他', [ref(4)]],
  ['彼', [ref(5, { score: -2 }), ref(6)]],
  ['人', [ref(7), ref(8, { score: 3.5, afterNumber: 2, isAttached: true }), ref(12, { afterNumber: 1, isAttached: true })]],
  ['はいい', [ref(9, { score: 0 })]],
  ['いい', [ref(10)]],
  ['は', [ref(11)]],
]);

function press(line: string, text: string): { readonly text: string; readonly index: number | null } | null {
  const search = planWordSearch(line, line.indexOf(text));
  const found = search && pickJapaneseWord(search, TABLE);
  return found ? { text: found.piece.text, index: found.match?.ref.index ?? null } : null;
}

const hasBase = (text: string, base: string, conjugation: string): boolean =>
  guessBaseForms(text).some((form) => form.text === base && form.conjugation === conjugation);

describe('domain/japanese-forms', () => {
  it.each([
    ['食べられなかった', '食べる', '1'], ['行ってしまった', '行く', '5'], ['飲んじゃった', '飲む', '5'],
    ['泳いだ', '泳ぐ', '5'], ['話せば', '話す', '5'], ['帰ろう', '帰る', '5'], ['急がない', '急ぐ', '5'],
    ['来なかった', '来る', 'k'], ['しなければ', 'する', 's'], ['美しくない', '美しい', 'i'], ['食べてみたい', '食べる', '1'],
  ])('leads %s back to %s', (text, base, conjugation) => {
    expect(hasBase(text, base, conjugation)).toBe(true);
  });

  it('keeps the text itself first', () => {
    expect(guessBaseForms('映画')[0]).toEqual({ text: '映画', conjugation: '' });
  });
});

describe('domain/japanese-words', () => {
  it('splits a line without losing a character', () => {
    const line = '「昨日、3人で映画を見た。」';
    expect(splitJapaneseLine(line).map(({ text }) => text).join('')).toBe(line);
    expect(splitJapaneseLine(line).filter(({ isWord }) => isWord).map(({ text }) => text)).toContain('映画');
  });

  it('finds the whole verb from any part of it', () => {
    for (const part of ['食', 'べ', 'なか', 'た']) {
      expect(press('食べられなかった。', part)).toEqual({ text: '食べられなかった', index: 1 });
    }
    expect(press('全然分からない', '分')).toEqual({ text: '分からない', index: 2 });
  });

  it('prefers the common word, and the counter only after a number', () => {
    expect(press('彼が来た', '彼')?.index).toBe(6);
    expect(press('あの人だ', '人')?.index).toBe(7);
    expect(press('5人が来た', '人')?.index).toBe(8);
  });

  it('does not glue a particle to the next word, nor keep one glued to the word', () => {
    expect(press('彼はいい', 'いい')).toEqual({ text: 'いい', index: 10 });
    expect(press('国内の他の都市', '他')).toEqual({ text: '他', index: 4 });
    expect(splitJapaneseLine('辰巳の森').map(({ text }) => text)).toContain('森');
  });

  it('returns the pressed piece when the dictionary has nothing', () => {
    expect(press('東京へ行く', '東京')).toEqual({ text: '東京', index: null });
  });
});

describe('domain/japanese-meaning', () => {
  const SUDDENLY = [{ pos: 'adv', gloss: 'swiftly; rapidly' }, { pos: 'adv', gloss: 'abruptly; suddenly (of rain)' }];

  it('marks one word and drops the quotes already in the line', () => {
    expect(markJapaneseWord('「急に」雨が降る', { start: 1, text: '急に' })).toBe('「急に」雨が降る');
    expect(markJapaneseWord('彼は「はい」と言う', { start: 7, text: '言う' })).toBe('彼ははいと「言う」');
  });

  it('chooses the meaning that appears in the English line, best wording first', () => {
    expect(chooseSense(SUDDENLY, 'Suddenly it started to rain.')).toEqual({ index: 1, glosses: ['suddenly', 'abruptly'] });
    expect(chooseSense(SUDDENLY, 'It rained.')).toEqual({ index: 0, glosses: ['swiftly', 'rapidly'] });
    expect(chooseSense([], 'It rained.')).toBeNull();
  });

  it('tidies and merges translations', () => {
    expect(joinTranslations(['Để bơi.', 'bơi'])).toBe('bơi');
    expect(joinTranslations(['Đột nhiên', 'đột ngột'])).toBe('đột nhiên; đột ngột');
    expect(joinTranslations(['Trung Quốc'])).toBe('Trung Quốc');
    expect(joinTranslations(['', ' '])).toBeNull();
    expect(joinTranslations(['greenway'], ['greenway'])).toBeNull();
  });

  it('trusts the marked English words only when the dictionary agrees', () => {
    const senses = [{ pos: 'noun', gloss: 'sink' }];
    expect(confirmMarked('There is a TV and a "sink", too.', chooseSense(senses, 'sink'), senses)).toBe('sink');
    expect(confirmMarked('There is a "TV" and a sink.', chooseSense(senses, 'sink'), senses)).toBeNull();
    expect(confirmMarked('"a" "sink"', chooseSense(senses, 'sink'), senses)).toBeNull();
  });
});
