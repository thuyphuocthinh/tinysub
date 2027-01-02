import { gzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { splitJapaneseLine } from '../../domain/japanese-words';
import { lookUpJapanese, type JapaneseLookup } from '../japanese-dictionary';

/** Gói thật không nằm trong git, nên dùng một gói nhỏ cùng định dạng. */
const SHARD_COUNT = 128;
const shardOf = (text: string): number => (text.codePointAt(0) ?? 0) % SHARD_COUNT;
const DRINK = { k: ['飲む'], r: ['のむ'], s: [['verb', ['to drink']]] };
const THANKS = { k: ['有難う'], r: ['ありがとう'], s: [['intj', ['thank you', 'thanks']]], u: 1 };
const PACK: Readonly<Record<number, unknown>> = {
  [shardOf('飲')]: { e: [DRINK], x: { 飲む: [[4.5, '5', 0, 0]] } },
  [shardOf('の')]: { e: [], x: { のむ: [[1, '5', 0, 0, shardOf('飲')]] } },
  [shardOf('有')]: { e: [THANKS], x: { 有難う: [[1, '', 0, 0]] } },
  [shardOf('あ')]: { e: [], x: { ありがとう: [[4, '', 0, 0, shardOf('有')]] } },
};
const EMPTY = { e: [], x: {} };
const fetchShard = vi.fn((url: string) => {
  const number = Number.parseInt(url.split('/').at(-1) ?? '', 10);
  return Promise.resolve(new Response(gzipSync(JSON.stringify(PACK[number] ?? EMPTY))));
});

function press(line: string, at = 0): Promise<JapaneseLookup> {
  const piece = splitJapaneseLine(line).find(({ start, text }) => start <= at && at < start + text.length);
  if (!piece) throw new Error('No piece');
  return lookUpJapanese(line, piece);
}

describe('engine/japanese-dictionary', () => {
  beforeAll(() => {
    vi.stubGlobal('chrome', { runtime: { getURL: (path: string) => path } });
    vi.stubGlobal('fetch', fetchShard);
  });

  it('returns the whole word with its base form, reading and meanings', async () => {
    expect(await press('飲みました', 2)).toEqual({
      piece: { text: '飲みました', start: 0, isWord: true },
      entry: { headword: '飲む', reading: 'のむ', senses: [{ pos: 'verb', gloss: 'to drink' }] },
    });
  });

  it('writes the kanji of a word heard in kana, unless it is usually written in kana', async () => {
    expect((await press('のむ')).entry?.headword).toBe('飲む');
    expect((await press('ありがとう')).entry).toEqual({ headword: 'ありがとう', senses: [{ pos: 'intj', gloss: 'thank you; thanks' }] });
  });

  it('answers without an entry when the word is unknown', async () => {
    expect(await press('東京')).toEqual({ piece: { text: '東京', start: 0, isWord: true }, entry: null });
  });

  it('reads every part of the pack once', async () => {
    fetchShard.mockClear();
    await Promise.all([press('飲みました'), press('飲まない')]);
    const urls = fetchShard.mock.calls.map(([url]) => url);
    expect(new Set(urls).size).toBe(urls.length);
    expect(urls).not.toContain(`dictionary/ja-en/${shardOf('飲')}.json.gz`);
  });
});
