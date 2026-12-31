import { describe, expect, it } from 'vitest';
import { CaptionPipeline } from '../caption-pipeline';
import type { TinyAsrStreamEvent, TinyAsrWord } from '../tinyasr.types';
import { joinWords } from '../transcript.store';

const toWords = (text: string): TinyAsrWord[] =>
  text.split(' ').filter(Boolean).map((word) => ({ text: word }));
const partial = (text: string): TinyAsrStreamEvent => ({ type: 'partial', open: toWords(text), tail: [] });
const commit = (text: string): TinyAsrStreamEvent => ({ type: 'commit', words: toWords(text) });

function createStream(lang = 'en') {
  const pipeline = new CaptionPipeline();
  pipeline.setLanguage(lang);
  const shown = (): string => pipeline.display.liveLine || pipeline.display.committedLine;
  return {
    pipeline,
    shown,
    feed: (...events: TinyAsrStreamEvent[]): string => {
      pipeline.push(events);
      return shown();
    },
  };
}

describe('domain/caption-pipeline', () => {
  it('holds back only the last unconfirmed word and hides the temporary period', () => {
    const { feed, pipeline } = createStream();
    expect(feed(partial('Styles in the way.'))).toBe('Styles in the');
    expect(feed(partial('Styles in the West could laugh.'))).toBe('Styles in the West could');
    expect(feed(partial('Styles in the West could lag.'))).toBe('Styles in the West could');
    expect(feed(partial('Styles in the West could lag.'))).toBe('Styles in the West could lag');
    expect(joinWords(pipeline.transcript.open)).toBe('Styles in the West could lag');
  });

  it('never blocks a whole sentence because one early word keeps changing', () => {
    const { feed } = createStream();
    feed(partial('Barsa has two languages and half'));
    expect(feed(partial('Barca has two languages and half prefer Catalan'))).toBe('Barca has two languages and half prefer');
  });

  it('keeps the finished sentence until the next has a few words, and never shows both', () => {
    const { feed, pipeline } = createStream();
    feed(partial('The old sentence is'));
    expect(feed(commit('The old sentence is done.'))).toBe('The old sentence is done.');
    expect(pipeline.display.liveLine).toBe('');
    feed(partial('Now we'));
    expect(feed(partial('Now we'))).toBe('The old sentence is done.');
    feed(partial('Now we start again'));
    expect(feed(partial('Now we start again'))).toBe('Now we start again');
    expect(pipeline.display.committedLine).toBe('');
  });

  it('stays on the next sentence when only the previous one is committed', () => {
    const { feed } = createStream('vi');
    const both = 'Có nhiều quốc gia độc lập. Thông thường, việc đi qua';
    feed(partial(both));
    expect(feed(partial(both))).toBe('Thông thường, việc đi qua');
    expect(
      feed(commit('Có nhiều quốc gia độc lập.'), partial('Thông thường, việc đi qua nhiều')),
    ).toBe('Thông thường, việc đi qua');
  });

  it('ignores a period that is followed by a lowercase word', () => {
    const { feed } = createStream();
    const text = 'Begin with a capital letter. even in the middle';
    feed(partial(text));
    expect(feed(partial(text))).toBe('Begin with a capital letter even in the middle');
  });

  it('breaks between speakers on a long pause even without punctuation', () => {
    const { feed } = createStream();
    const open = [
      { text: 'Are', start: 0, end: 0.2 },
      { text: 'you', start: 0.2, end: 0.4 },
      { text: 'coming', start: 0.4, end: 0.9 },
      { text: 'yes', start: 2.4, end: 2.7 },
      { text: 'right', start: 2.7, end: 3 },
      { text: 'now', start: 3, end: 3.2 },
    ];
    feed({ type: 'partial', open, tail: [] });
    expect(feed({ type: 'partial', open, tail: [] })).toBe('yes right now');
  });

  it('pages long speech so each caption stays short and only moves forward', () => {
    const { feed } = createStream();
    const words = Array.from({ length: 60 }, (_, index) => `word${index}`);
    const starts: string[] = [];
    words.forEach((_, index) => {
      const text = feed(partial(words.slice(0, index + 1).join(' ')));
      expect(text.length).toBeLessThanOrEqual(72);
      const start = text.split(' ')[0] ?? '';
      if (start && starts.at(-1) !== start) starts.push(start);
    });
    expect(new Set(starts).size).toBe(starts.length);
    expect(starts.length).toBeGreaterThan(3);
  });

  it('handles scripts without spaces and drops the stray period (ja)', () => {
    const { feed } = createStream('ja');
    feed(partial('公用語は二つあります。'));
    expect(feed(partial('公用語は二つあります。約半数が'))).toContain('公用語は二つ');
    const last = feed(commit('公用語は二つあります。約半数が英語を好み、理解しています。.'));
    expect(last).toBe('約半数が英語を好み、理解しています。');
  });

  it('starts clean after a replace event and after reset', () => {
    const { feed, pipeline } = createStream();
    feed(commit('Something wrong was here.'));
    const fixed = feed({ type: 'replace', words: toWords('Totally rewritten history is here.') });
    expect(fixed).toBe('Totally rewritten history is here.');
    pipeline.reset();
    expect(pipeline.display).toEqual({ committedLine: '', liveLine: '' });
  });
});
