import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { makeConversations, mixBackground } from './conditions.mjs';
import { chrF, countErrors, countGluedCues, percentile } from './metrics.mjs';
import { describeChange, describeMachineChange, readPrevious, saveResults } from './report.mjs';
import { groupDrafts, summarizeLive } from '../tasks/live-translation.mjs';
import { summarizeAi } from '../tasks/translation-ai.mjs';
import { assemblePassage, parseSegmentName } from './yodas.mjs';
import { encodeWav, findSpeech, joinClips, parseWav, SAMPLE_RATE } from './wav.mjs';

describe('bench/metrics', () => {
  it('counts wrong words, ignoring punctuation and case', () => {
    expect(countErrors('The cat sat.', ['the cat sat down'], 'en')).toEqual({ errors: 1, total: 4 });
    expect(countErrors('公用語です。', ['公用語だ'], 'ja')).toEqual({ errors: 2, total: 4 });
    expect(countErrors('', ['one two'], 'en')).toEqual({ errors: 2, total: 2 });
  });

  it('accepts whichever spelling of the reference is closer', () => {
    expect(countErrors('twenty years', ['20 years', 'twenty years'], 'en').errors).toBe(0);
  });

  it('scores translations from 0 to 100', () => {
    expect(chrF([['Lịch sử lặp lại', 'Lịch sử lặp lại']])).toBeCloseTo(100);
    expect(chrF([['abc', 'xyz']])).toBe(0);
    const close = chrF([['Lịch sử lặp lại nhiều lần', 'Lịch sử thường lặp lại']]);
    expect(close).toBeGreaterThan(chrF([['Hôm nay trời mưa to', 'Lịch sử thường lặp lại']]));
    expect(percentile([3, 1, 2], 0.5)).toBe(2);
  });
});

describe('bench/hard audio', () => {
  const tone = (length, level) => Float32Array.from({ length }, (_, i) => level * Math.sin(i / 5));
  const power = (samples) => samples.reduce((sum, value) => sum + value * value, 0) / samples.length;

  it('mixes music at the requested loudness', () => {
    const speech = tone(16_000, 0.2);
    const mixed = mixBackground(speech, Float32Array.from({ length: 3_000 }, (_, i) => (i % 2 ? 0.9 : -0.9)), 10);
    const added = mixed.map((value, i) => value - speech[i]);
    expect(10 * Math.log10(power(speech) / power(added))).toBeCloseTo(10, 1);
  });

  it('puts speakers back to back with only a short pause', () => {
    const silence = new Float32Array(8_000);
    const clip = (text) => ({ text, normalized: text, samples: Float32Array.from([...silence, ...tone(1_600, 0.5), ...silence]) });
    const [talk, ...rest] = makeConversations([clip('a'), clip('b'), clip('c')], { size: 2, gapSec: 0.2 });
    expect(rest).toEqual([]);
    expect(talk.sentences).toEqual([['a', 'a'], ['b', 'b']]);
    expect(talk.samples.length / 16_000).toBeCloseTo(0.4, 1);
  });

  it('notices when two speakers end up in one line', () => {
    const sentences = ['the cat sat down', 'my brother plays football'];
    expect(countGluedCues(['The cat sat down.', 'My brother plays football.'], sentences, 'en')).toBe(0);
    expect(countGluedCues(['The cat sat down my brother', 'plays football.'], sentences, 'en')).toBe(1);
  });

  it('rebuilds a passage from captions, keeping real pauses', () => {
    expect(parseSegmentName('a-b_c-00012-00000766-00001096.wav')).toEqual({ video: 'a-b_c', index: 12, startSec: 7.66, endSec: 10.96 });
    const segment = (index, startSec, text) => ({ index, startSec, text, samples: new Float32Array(1_600).fill(index) });
    const { text, samples } = assemblePassage([segment(2, 10.2, 'two'), segment(1, 10, 'one')]);
    expect(text).toBe('one two');
    expect([samples.length, samples[0], samples[2_000], samples[3_300]]).toEqual([4_800, 1, 0, 2]);
  });
});

describe('bench/live translation', () => {
  const shown = [
    { at: 1, source: 'The cat sat', line: 'Con mèo ngồi' },
    { at: 2, source: 'The cat sat on the mat', line: 'Mèo đã ngồi trên thảm' },
    { at: 9, source: 'It rains today', line: 'Hôm nay trời mưa' },
  ];

  it('treats growing drafts of one sentence as one line', () => {
    expect(groupDrafts(shown).map((group) => group.length)).toEqual([2, 1]);
  });

  it('scores the last line of each sentence and counts rewrites and delay', () => {
    const sentences = [
      { text: 'The cat sat on the mat', vi: 'Mèo đã ngồi trên thảm', whole: 'Mèo đã ngồi trên thảm', endSec: 1.5 },
      { text: 'It rains today', vi: 'Hôm nay trời mưa', whole: 'Hôm nay trời mưa', endSec: 8 },
    ];
    const summary = summarizeLive(shown, sentences, 12);
    expect(summary).toMatchObject({ chrF: 100, missing: 0, rewritesPerSentence: 0.5, linesPerSentence: 1, tooFastPercent: 0 });
    expect(summary.delaySec).toBe(1);
  });

  it('reads a long sentence shown in pages as one translation, not as rewrites', () => {
    const source = 'The cat sat on the mat and it rains today';
    const sentences = [{ text: source, vi: 'Mèo đã ngồi trên thảm và hôm nay trời mưa', whole: '', endSec: 2 }];
    const pages = [
      { at: 1, source, line: 'Mèo ngồi trên thảm', offset: 0 },
      { at: 2, source, line: 'Mèo đã ngồi trên thảm', offset: 0 },
      { at: 4, source, line: 'và hôm nay', offset: 22 },
      { at: 5, source, line: 'và hôm nay trời mưa', offset: 23 },
    ];
    expect(summarizeLive(pages, sentences, 12)).toMatchObject({ chrF: 100, rewritesPerSentence: 1, linesPerSentence: 1 });
  });

  it('flags a final translation that is replaced before anyone can read it', () => {
    const sentences = [
      { text: 'The cat sat on the mat', vi: 'Mèo đã ngồi trên thảm', whole: '', endSec: 2 },
      { text: 'It rains today', vi: 'Hôm nay trời mưa', whole: '', endSec: 4 },
    ];
    const line = (at, source, text) => ({ at, source, line: text });
    const rain = line(3.2, 'It rains today', 'Hôm nay trời mưa');
    const late = [line(1, 'The cat', 'Con mèo'), line(3, 'The cat sat on the mat', 'Mèo đã ngồi trên thảm'), rain];
    const growing = [line(1, 'The cat sat on the', 'Mèo đã ngồi trên'), line(3, 'The cat sat on the mat', 'Mèo đã ngồi trên thảm'), rain];
    expect(summarizeLive(late, sentences, 12).vanishedPercent).toBe(50);
    expect(summarizeLive(growing, sentences, 12).vanishedPercent).toBe(0);
  });
});

describe('bench/translation-ai', () => {
  it('scores what the viewer sees: the fast translation when AI gives no answer', () => {
    const summary = summarizeAi({
      answers: [{ text: 'Bầy sư tử đang ngủ', ms: 1_000 }, { text: '', ms: 8_000 }],
      fast: ['Niềm tự hào đang ngủ', 'Trời mưa to'],
      references: ['Bầy sư tử đang ngủ', 'Trời mưa to'],
    });
    expect(summary).toMatchObject({ chrF: 100, unanswered: 1, sentences: 2, p90Sec: 8 });
    expect(summary.fastChrF).toBeLessThan(100);
  });
});

describe('bench/audio', () => {
  it('keeps track of where speech starts in the joined recording', () => {
    const clip = new Float32Array(SAMPLE_RATE * 2);
    clip.fill(0.5, SAMPLE_RATE * 0.5, SAMPLE_RATE * 1.5);
    expect(findSpeech(clip)).toEqual({ startSec: 0.5, endSec: 1.5 });
    const { samples, spans } = joinClips([{ samples: clip }, { samples: clip }], 1);
    expect(spans[1].startSec).toBeCloseTo(3.5);
    const decoded = parseWav(encodeWav(samples));
    expect(decoded).toHaveLength(samples.length);
    expect(decoded[SAMPLE_RATE]).toBeCloseTo(0.5, 3);
  });
});

describe('bench/report', () => {
  it('refuses to compare delays when the computer runs at a different speed', () => {
    expect(describeMachineChange({ cpuMs: 50 }, { cpuMs: 48 })).toBe('');
    expect(describeMachineChange({ cpuMs: 100 }, { cpuMs: 50 })).toContain('chậm hơn 100%');
    expect(describeMachineChange({ chrF: 1 }, { chrF: 2 })).toBe('');
  });

  it('does not call normal variation an improvement', () => {
    const metric = { key: 'sec', lowerIsBetter: true, noise: 0.05 };
    expect(describeChange({ sec: 0.35 }, { sec: 0.38 }, metric)).toBe('gần như không đổi');
    expect(describeChange({ sec: 0.2 }, { sec: 0.38 }, metric)).toBe('-0.18 (tốt hơn)');
    expect(describeChange({ sec: 0.6 }, { sec: 0.38 }, metric)).toBe('+0.22 (kém hơn)');
  });

  it('compares with the closest older version and keeps tasks that were not measured again', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tinysub-bench-'));
    const save = (version, results) => saveResults(dir, { version, environment: {}, results });
    save('0.3.9', { latency: 1 });
    save('0.3.10', { latency: 2 });
    save('0.3.10', { timing: 3 });
    expect(readPrevious(dir, '0.4.0')).toMatchObject({ version: '0.3.10', results: { latency: 2, timing: 3 } });
    expect(readPrevious(dir, '0.3.10')?.version).toBe('0.3.9');
    expect(readPrevious(dir, '0.3.9')).toBeNull();
    fs.rmSync(dir, { recursive: true });
  });
});
