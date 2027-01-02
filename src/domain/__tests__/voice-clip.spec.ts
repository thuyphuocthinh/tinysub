import { describe, expect, it } from 'vitest';
import { findVoice, toRecognizerSamples } from '../voice-clip';

const RATE = 16_000;

/** Tiếng nền đều, cộng một đoạn nói to hơn. */
function makeTurn(noise: number, voice: number, fromSec = 1, toSec = 2): Float32Array {
  return Float32Array.from({ length: RATE * 4 }, (_, at) => {
    const speaking = at >= fromSec * RATE && at < toSec * RATE;
    return Math.sin(at / 5) * (speaking ? voice : noise);
  });
}

describe('domain/voice-clip', () => {
  it('keeps only the spoken part, with a little room on both sides', () => {
    const clip = findVoice(makeTurn(0.001, 0.2), RATE);
    expect(clip?.startSec).toBeCloseTo(0.8, 1);
    expect(clip?.durationSec).toBeCloseTo(1.5, 1);
    expect(clip?.gain).toBeCloseTo(3.5, 1);
  });

  it.each([
    ['nothing at all', new Float32Array(0)],
    ['a silent room', makeTurn(0, 0)],
    ['a noisy room without speech', makeTurn(0.012, 0.012)],
    ['a short click', makeTurn(0.001, 0.5, 1, 1.1)],
  ])('treats %s as a silent turn', (_name, samples) => {
    expect(findVoice(samples, RATE)).toBeNull();
  });

  it('still hears someone who speaks through the whole turn, and never boosts without limit', () => {
    expect(findVoice(makeTurn(0.3, 0.3), RATE)?.durationSec).toBeCloseTo(4, 1);
    expect(findVoice(makeTurn(0.0001, 0.02), RATE)?.gain).toBe(4);
  });

  it('hands the recogniser only the spoken part, at its own rate and loud enough', () => {
    const samples = Float32Array.from({ length: 48_000 * 3 }, (_, at) => (at >= 48_000 && at < 96_000 ? 0.1 : 0));
    const ready = toRecognizerSamples({ samples, sampleRate: 48_000, startSec: 1, durationSec: 1, gain: 4 });
    expect(Math.abs(ready.length - RATE)).toBeLessThan(5);
    expect(ready[RATE / 2]).toBeCloseTo(0.4);
  });
});
