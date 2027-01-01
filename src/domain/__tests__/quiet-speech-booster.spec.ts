import { describe, expect, it } from 'vitest';
import { QuietSpeechBooster } from '../quiet-speech-booster';

const CHUNK = 640;
const CHUNKS_PER_SEC = 25;

const tone = (peak: number): Float32Array =>
  Float32Array.from({ length: CHUNK }, (_, i) => peak * Math.sin(i * 0.2));

const peakOf = (samples: Float32Array): number =>
  samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0);

function play(booster: QuietSpeechBooster, chunk: Float32Array, seconds: number): Float32Array {
  let last = chunk;
  for (let i = 0; i < seconds * CHUNKS_PER_SEC; i += 1) last = booster.process(chunk);
  return last;
}

describe('domain/quiet-speech-booster', () => {
  it('leaves normal volume untouched', () => {
    const booster = new QuietSpeechBooster();
    const chunk = tone(0.2);
    expect(play(booster, chunk, 3)).toBe(chunk);
  });

  it('raises very quiet speech to a normal level', () => {
    const quiet = tone(0.0005);
    const heard = peakOf(play(new QuietSpeechBooster(), quiet, 3));
    expect(heard / peakOf(quiet)).toBeGreaterThan(80);
    expect(heard).toBeLessThan(0.06);
  });

  it('raises the volume gradually', () => {
    const quiet = tone(0.0005);
    const first = new QuietSpeechBooster().process(quiet);
    expect(peakOf(first) / peakOf(quiet)).toBeLessThan(1.2);
  });

  it('drops back at once when the speech gets loud, without clipping', () => {
    const booster = new QuietSpeechBooster();
    play(booster, tone(0.0005), 3);
    const loud = tone(0.5);
    expect(booster.process(loud)).toBe(loud);
  });

  it('keeps the boost through a short pause', () => {
    const booster = new QuietSpeechBooster();
    const quiet = tone(0.001);
    const before = peakOf(play(booster, quiet, 3));
    play(booster, new Float32Array(CHUNK), 2);
    expect(peakOf(booster.process(quiet)) / before).toBeCloseTo(1, 0);
  });

  it('does not raise near-silence', () => {
    const hiss = tone(0.00005);
    expect(play(new QuietSpeechBooster(), hiss, 3)).toBe(hiss);
  });
});
