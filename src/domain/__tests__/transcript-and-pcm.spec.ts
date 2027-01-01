import { describe, expect, it } from 'vitest';
import { PCM_CHUNK_SAMPLES, Pcm16kResampler } from '../pcm-resampler';
import { DEFAULT_SETTINGS, getLanguagePack, LANGUAGE_PACKS } from '../tinyasr.types';
import {
  applyStreamEvents,
  EMPTY_LIVE_TRANSCRIPT,
  joinWords,
} from '../transcript.store';

describe('domain/pcm-resampler & transcript.store', () => {
  it('downsamples 48 kHz input into 640-sample 16 kHz chunks and flushes remainder', () => {
    const resampler = new Pcm16kResampler(48_000);
    const chunks = resampler.push(new Float32Array(2_400).fill(0.4));
    expect(chunks.length).toBe(1);
    expect(chunks[0]?.length).toBe(PCM_CHUNK_SAMPLES);
    expect(chunks[0]?.[8]).toBeCloseTo(0.4, 3);
    expect(resampler.flush()).not.toBeNull();
    expect(resampler.flush()).toBeNull();
    expect(() => new Pcm16kResampler(0)).toThrow('Invalid input sample rate');
  });

  it('reduces stream events and drops the stray Latin period after a CJK sentence end', () => {
    const state = applyStreamEvents(EMPTY_LIVE_TRANSCRIPT, [
      { type: 'partial', open: [{ text: 'Hello' }], tail: [{ text: 'world' }] },
      { type: 'commit', words: [{ text: 'Hello' }, { text: ',', join: true }, { text: 'world.' }] },
    ]);
    expect(joinWords(state.committed)).toBe('Hello, world.');
    expect(state.open).toEqual([]);
    expect(joinWords([{ text: '出てくるでしょう。.' }])).toBe('出てくるでしょう。');
    expect(joinWords([{ text: 'Wait...' }])).toBe('Wait...');
  });

  it('resolves supported language packs with badges and default backdrop settings', () => {
    expect(DEFAULT_SETTINGS.lang).toBe('auto');
    expect(DEFAULT_SETTINGS.translationMode).toBe('fast');
    expect(DEFAULT_SETTINGS.backdrop).toBe('glass');
    expect(getLanguagePack('vi').file).toBe('vi.tzf');
    expect(getLanguagePack('vi').badge).toBe('VI');
    expect(getLanguagePack('ja').file).toBe('ja.tzf');
    expect(getLanguagePack('en').file).toBe('en-ru-uk.tzf');
    expect(LANGUAGE_PACKS.every((pack) => pack.badge.length >= 2)).toBe(true);
  });
});
