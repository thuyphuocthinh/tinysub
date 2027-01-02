import { describe, expect, it } from 'vitest';
import { guessHeadwords, markWord, orderSenses, pickMeaning, resolveLookupLanguage, splitLine } from '../word-lookup';

const words = (line: string): readonly string[] =>
  splitLine(line).filter((piece) => piece.isWord).map((piece) => piece.text);

describe('domain/word-lookup', () => {
  it('puts a nearly matching meaning before unrelated ones, ignoring filler words', () => {
    const senses = ['Sự cho phép.', 'Để lại, bỏ lại.', 'Bỏ đi, rời đi, lên đường đi.'].map((gloss) => ({ pos: 'verb', gloss }));
    expect(orderSenses(senses, 'rời khỏi').map(({ gloss }) => gloss)[0]).toBe('Bỏ đi, rời đi, lên đường đi.');
    expect(orderSenses(senses, 'sự cho')).toEqual(senses);
  });

  it('is offered only for English and Japanese lines read by someone using Vietnamese', () => {
    expect(resolveLookupLanguage('en', 'vi', 'en')).toBe('en');
    expect(resolveLookupLanguage('en', 'off', 'vi')).toBe('en');
    expect(resolveLookupLanguage('ja', 'vi', 'vi')).toBe('ja');
    expect(resolveLookupLanguage('en', 'off', 'en')).toBeNull();
    expect(resolveLookupLanguage('en', 'ja', 'vi')).toBeNull();
    expect(resolveLookupLanguage('ko', 'vi', 'vi')).toBeNull();
  });

  it('splits a line into words without losing a character', () => {
    const line = '“Don’t go,” she said: 35mm well-known films!';
    expect(words(line)).toEqual(['Don’t', 'go', 'she', 'said', 'mm', 'well-known', 'films']);
    expect(splitLine(line).map((piece) => piece.text).join('')).toBe(line);
  });

  it('tries the exact word first, then drops endings', () => {
    expect(guessHeadwords("Captain's").exact).toEqual(["captain's", 'captain']);
    expect(guessHeadwords('stopped').stems).toContain('stop');
    expect(guessHeadwords('studies').stems[0]).toBe('study');
    expect(guessHeadwords('making').stems).toContain('make');
  });

  it('marks one place only, even when the line already has quotes or repeats the word', () => {
    const line = 'He said "can" can open.';
    const second = splitLine(line).filter((piece) => piece.text === 'can')[1];
    expect(second && markWord(line, second)).toBe('He said can "can" open.');
  });

  it('takes the marked words of the translated line', () => {
    expect(pickMeaning('dam', 'Sau khi "đập" được xây vào năm 1963', 'con thú mẹ')).toBe('đập');
    expect(pickMeaning('table', 'trên “Bảng” tuần hoàn.', 'cái bàn')).toBe('bảng');
  });

  it('falls back to the word alone when the marks are lost, doubled, too long or swallowed a neighbour', () => {
    expect(pickMeaning('letter', 'bằng chữ in hoa', 'Thư')).toBe('thư');
    expect(pickMeaning('turn', '"lần" này "lượt"', 'xoay')).toBe('xoay');
    expect(pickMeaning('under', '"một câu rất dài đã bị ôm vào"', 'dưới')).toBe('dưới');
    expect(pickMeaning('hands', 'với "tay sạch sẽ" ướt', 'tay')).toBe('tay');
    expect(pickMeaning('invertebrates', 'vi tảo', 'Động vật không xương sống')).toBe('động vật không xương sống');
  });

  it('says nothing rather than repeating the English word', () => {
    expect(pickMeaning('wicket', 'mất "wicket"', 'Wicket')).toBeNull();
    expect(pickMeaning("Abby's", '"Abby"', "Abby's")).toBeNull();
    expect(pickMeaning('well', '', '')).toBeNull();
  });

  it('puts the dictionary meaning that fits the line first and keeps the others in order', () => {
    const senses = ['Dây, xích.', 'Bù nhìn.', '(từ lóng) anh chàng, gã.'].map((gloss) => ({ pos: 'noun', gloss }));
    expect(orderSenses(senses, 'gã').map((sense) => sense.gloss)).toEqual(['(từ lóng) anh chàng, gã.', 'Dây, xích.', 'Bù nhìn.']);
    expect(orderSenses(senses, null)).toBe(senses);
    const delay = [{ pos: 'noun', gloss: 'Người tù.' }, { pos: 'noun', gloss: 'Sự trễ, sự chậm.' }];
    expect(orderSenses(delay, 'trễ')[0]?.gloss).toBe('Sự trễ, sự chậm.');
  });
});
