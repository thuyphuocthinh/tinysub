import { describe, expect, it } from 'vitest';
import { isTranslationBehind, TranslationLag } from '../bilingual-sync';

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

  it('dims the old translation only when it stays behind for 0.8 seconds', () => {
    const lag = new TranslationLag();
    expect(lag.check(FIRST, 0)).toEqual({ stale: false, waitMs: null });
    expect(lag.check(AHEAD, 1_000)).toEqual({ stale: false, waitMs: 800 });
    expect(lag.check({ ...AHEAD, caption: 'And then tell me about it' }, 1_800)).toEqual({ stale: true, waitMs: null });
    expect(lag.check(CAUGHT_UP, 2_100)).toEqual({ stale: false, waitMs: null });
  });

  it('does not dim when the translation arrives in time, or when there is none', () => {
    const lag = new TranslationLag();
    lag.check(AHEAD, 0);
    expect(lag.check(CAUGHT_UP, 700).stale).toBe(false);
    expect(lag.check(AHEAD, 900).waitMs).toBe(800);
    lag.reset();
    expect(lag.check({ ...AHEAD, translation: '' }, 5_000)).toEqual({ stale: false, waitMs: null });
  });
});
