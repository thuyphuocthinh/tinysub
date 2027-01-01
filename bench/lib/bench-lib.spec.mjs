import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { chrF, countErrors, percentile } from './metrics.mjs';
import { describeChange, describeMachineChange, readPrevious, saveResults } from './report.mjs';
import { summarizeAi } from '../tasks/translation-ai.mjs';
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
