import { TINYASR_TARGET_SAMPLE_RATE } from '../domain/tinyasr.types';

const PROBE_INTERVAL_SAMPLES = TINYASR_TARGET_SAMPLE_RATE * 2;
const MAX_BUFFER_SAMPLES = TINYASR_TARGET_SAMPLE_RATE * 6;
const MIN_EARLY_CONFIDENCE = 0.45;
const RELAXED_ACCEPT_SAMPLES = TINYASR_TARGET_SAMPLE_RATE * 5;

export class LidAudioBuffer {
  private readonly chunks: Float32Array[] = [];
  private bufferedSamples = 0;
  private samplesSinceProbe = 0;

  constructor(readonly candidatesCsv: string) {}

  push(chunk: Float32Array): void {
    this.chunks.push(chunk);
    this.bufferedSamples += chunk.length;
    this.samplesSinceProbe += chunk.length;

    while (this.bufferedSamples > MAX_BUFFER_SAMPLES && this.chunks.length > 1) {
      const dropped = this.chunks.shift();
      if (dropped) this.bufferedSamples -= dropped.length;
    }
  }

  shouldProbe(): boolean {
    if (this.samplesSinceProbe < PROBE_INTERVAL_SAMPLES) return false;
    this.samplesSinceProbe = 0;
    return this.bufferedSamples >= PROBE_INTERVAL_SAMPLES;
  }

  isConfidentEnough(confidence: number): boolean {
    if (confidence >= MIN_EARLY_CONFIDENCE) return true;
    return this.bufferedSamples >= RELAXED_ACCEPT_SAMPLES;
  }

  snapshot(): Float32Array {
    const merged = new Float32Array(this.bufferedSamples);
    let offset = 0;
    for (const chunk of this.chunks) {
      merged.set(chunk, offset);
      offset += chunk.length;
    }
    return merged;
  }

  takeChunks(): readonly Float32Array[] {
    const copy = [...this.chunks];
    this.chunks.length = 0;
    this.bufferedSamples = 0;
    this.samplesSinceProbe = 0;
    return copy;
  }
}
