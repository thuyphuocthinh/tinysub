import { describe, expect, it } from 'vitest';
import { PCM_CHUNK_SAMPLES, Pcm16kResampler } from '../pcm-resampler';
import { DEFAULT_SETTINGS, getLanguagePack, LANGUAGE_PACKS } from '../tinyasr.types';
import {
  applyStreamEvents,
  buildSubtitleDisplay,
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

  it('reduces stream events and builds a bounded 2-part live subtitle display', () => {
    const afterPartial = applyStreamEvents(EMPTY_LIVE_TRANSCRIPT, [
      { type: 'partial', open: [{ text: 'Hello' }], tail: [{ text: 'world' }] },
    ]);
    expect(buildSubtitleDisplay(afterPartial)).toEqual({
      committedLine: 'Hello',
      liveLine: 'world',
    });

    const afterCommit = applyStreamEvents(afterPartial, [
      { type: 'commit', words: [{ text: 'Hello' }, { text: ',', join: true }, { text: 'world.' }] },
    ]);
    expect(joinWords(afterCommit.committed)).toBe('Hello, world.');
    expect(buildSubtitleDisplay(afterCommit)).toEqual({
      committedLine: 'Hello, world.',
      liveLine: '',
    });
  });

  it('trims long committed text at a recent sentence boundary instead of clipping mid-sentence', () => {
    const longTranscript = applyStreamEvents(EMPTY_LIVE_TRANSCRIPT, [
      {
        type: 'commit',
        words: [
          {
            text: 'Đây là một câu giới thiệu rất dài về đội hình thi đấu và phong độ của câu lạc bộ ở mùa giải năm nay.',
          },
          { text: 'Rất nhiều biểu ngữ đã được giăng trên khán đài sân vận động.' },
        ],
      },
    ]);

    const display = buildSubtitleDisplay(longTranscript);
    expect(display.committedLine).toBe(
      'Rất nhiều biểu ngữ đã được giăng trên khán đài sân vận động.',
    );
    expect(display.committedLine.startsWith('Rất nhiều')).toBe(true);
  });

  it('trims long CJK committed text at sentence ends without requiring spaces', () => {
    const cjkTranscript = applyStreamEvents(EMPTY_LIVE_TRANSCRIPT, [
      {
        type: 'commit',
        words: [
          {
            text: '第一句非常长的台词用来测试中文和日文实时字幕会不会把好几句话全都挤在一起。第二句简短明了，应该完整显示。',
          },
        ],
      },
    ]);

    const display = buildSubtitleDisplay(cjkTranscript);
    expect(display.committedLine).toBe('第二句简短明了，应该完整显示。');
    expect(display.committedLine.length).toBeLessThanOrEqual(48);
  });

  it('resolves supported language packs with badges and default backdrop settings', () => {
    expect(DEFAULT_SETTINGS.lang).toBe('auto');
    expect(DEFAULT_SETTINGS.backdrop).toBe('glass');
    expect(getLanguagePack('vi').file).toBe('vi.tzf');
    expect(getLanguagePack('vi').badge).toBe('VI');
    expect(getLanguagePack('ja').file).toBe('ja.tzf');
    expect(getLanguagePack('en').file).toBe('en-ru-uk.tzf');
    expect(LANGUAGE_PACKS.every((pack) => pack.badge.length >= 2)).toBe(true);
  });
});
