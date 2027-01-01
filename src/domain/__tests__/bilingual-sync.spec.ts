import { describe, expect, it } from 'vitest';
import { BilingualSync, isTranslationBehind } from '../bilingual-sync';

const FIRST = { caption: 'The brain does not care', translation: 'Não không quan tâm', source: 'The brain does not care.' };
const AHEAD = { ...FIRST, caption: 'So try it again tomorrow' };
const CAUGHT_UP = { caption: 'So try it again tomorrow', translation: 'Vậy mai thử lại', source: 'So try it again' };

describe('domain/bilingual-sync', () => {
  it('knows which sentence a translation belongs to, even after small corrections', () => {
    expect(isTranslationBehind('The brain, does not care', 'the brain does')).toBe(false);
    expect(isTranslationBehind('a brain does not care', 'The brain does not care')).toBe(false);
    expect(isTranslationBehind('So try it again', 'The brain does not care.')).toBe(true);
    expect(isTranslationBehind('通过积极回忆', '因为我们每天')).toBe(true);
    expect(isTranslationBehind('通过积极回忆', '学生通过积极回忆学习')).toBe(false);
    expect(isTranslationBehind('Hello there', '')).toBe(false);
  });

  it('holds the old original line until the translation moves on', () => {
    const sync = new BilingualSync();
    expect(sync.advance(FIRST, 0)).toEqual({ caption: FIRST.caption, stale: false, waitMs: null });
    expect(sync.advance(AHEAD, 1_000)).toEqual({ caption: FIRST.caption, stale: false, waitMs: 800 });
    expect(sync.advance(CAUGHT_UP, 1_500)).toEqual({ caption: CAUGHT_UP.caption, stale: false, waitMs: null });
  });

  it('never holds longer than 0.8 seconds, then marks the old translation', () => {
    const sync = new BilingualSync();
    sync.advance(FIRST, 0);
    sync.advance(AHEAD, 1_000);
    expect(sync.advance(AHEAD, 1_800)).toEqual({ caption: AHEAD.caption, stale: true, waitMs: null });
    const nextSentence = { ...AHEAD, caption: 'And then tell me about it' };
    expect(sync.advance(nextSentence, 2_000)).toMatchObject({ caption: nextSentence.caption, stale: true });
    expect(sync.advance(CAUGHT_UP, 2_100).stale).toBe(false);
  });

  it('does not delay the original line without a translation or right after a pause', () => {
    const sync = new BilingualSync();
    sync.advance({ ...FIRST, translation: '' }, 0);
    expect(sync.advance({ ...AHEAD, translation: '' }, 100).caption).toBe(AHEAD.caption);
    sync.reset();
    expect(sync.advance(AHEAD, 200)).toMatchObject({ caption: AHEAD.caption, stale: true });
  });
});
