import { describe, expect, it } from 'vitest';
import { splitPages } from '../translation-pages';

const LONG =
  'Vì ô nhiễm ánh sáng thời hoàng kim của chúng không phải là vấn đề như ngày nay, chúng thường nằm ở các thành phố, dễ tiếp cận hơn những nơi được xây dựng trong thời hiện đại.';

describe('domain/translation-pages', () => {
  it('keeps a caption that fits two lines on one page', () => {
    expect(splitPages('Bộ não không quan tâm bạn chọn cái nào.', true)).toEqual([
      'Bộ não không quan tâm bạn chọn cái nào.',
    ]);
    expect(splitPages('', true)).toEqual([]);
  });

  it('turns the page at a clause and loses no word', () => {
    const pages = splitPages(LONG, true);
    expect(pages).toHaveLength(2);
    expect(pages[0]?.endsWith('các thành phố,')).toBe(true);
    expect(pages.join(' ')).toBe(LONG);
    expect(pages.every((page) => page.length <= 130)).toBe(true);
  });

  it('does not move earlier pages while the sentence is still growing', () => {
    const words = LONG.split(' ');
    const first = splitPages(LONG, false)[0];
    for (let count = words.length - 4; count <= words.length; count++) {
      expect(splitPages(words.slice(0, count).join(' '), false)[0]).toBe(first);
    }
  });

  it('never shows a page with only a few leftover words', () => {
    const words = Array.from({ length: 21 }, (_, i) => `chữ${i + 10}`);
    const line = [...words, 'lẻ', 'loi'].join(' ');
    expect(splitPages(line, false)).toHaveLength(1);
    const settled = splitPages(line, true);
    expect(settled).toHaveLength(2);
    expect(settled.join(' ')).toBe(line);
    expect(settled.every((page) => page.split(' ').length >= 10)).toBe(true);
  });

  it('counts characters for languages written without spaces', () => {
    const line = '光害は当時、今日ほど問題ではなかったため、それらは通常、都市やキャンパスにあり、現代に建てられたものより行きやすい場所にあります。';
    const pages = splitPages(line, true);
    expect(pages.length).toBeGreaterThan(1);
    expect(pages.join('')).toBe(line);
    expect(pages.every((page) => page.length <= 44)).toBe(true);
  });
});
