import { TINYASR_TARGET_SAMPLE_RATE } from '../domain/tinyasr.types';

const PROBE_INTERVAL_SAMPLES = TINYASR_TARGET_SAMPLE_RATE * 2;
const MID_BUFFER_SAMPLES = TINYASR_TARGET_SAMPLE_RATE * 4;
const RELAXED_ACCEPT_SAMPLES = TINYASR_TARGET_SAMPLE_RATE * 6;
const MAX_BUFFER_SAMPLES = TINYASR_TARGET_SAMPLE_RATE * 8;
/** Hai giây đầu dễ nhầm các ngôn ngữ gần giống nhau nên phải chắc hơn hẳn mới chốt. */
const EARLY_CONFIDENCE = 0.9;
const MID_CONFIDENCE = 0.6;
const MIN_FALLBACK_CONFIDENCE = 0.4;

export interface CapturedChunk {
  readonly samples: Float32Array;
  readonly capturedAt: number;
}

export class LidAudioBuffer {
  private readonly chunks: CapturedChunk[] = [];
  private bufferedSamples = 0;
  private samplesSinceProbe = 0;

  constructor(readonly candidatesCsv: string) {}

  push(samples: Float32Array, capturedAt: number): void {
    this.chunks.push({ samples, capturedAt });
    this.bufferedSamples += samples.length;
    this.samplesSinceProbe += samples.length;

    while (this.bufferedSamples > MAX_BUFFER_SAMPLES && this.chunks.length > 1) {
      const dropped = this.chunks.shift();
      if (dropped) this.bufferedSamples -= dropped.samples.length;
    }
  }

  shouldProbe(): boolean {
    if (this.samplesSinceProbe < PROBE_INTERVAL_SAMPLES) return false;
    this.samplesSinceProbe = 0;
    return this.bufferedSamples >= PROBE_INTERVAL_SAMPLES;
  }

  isConfidentEnough(confidence: number): boolean {
    if (confidence >= EARLY_CONFIDENCE) return true;
    if (this.bufferedSamples >= MID_BUFFER_SAMPLES && confidence >= MID_CONFIDENCE) return true;
    if (this.bufferedSamples >= RELAXED_ACCEPT_SAMPLES && confidence >= MIN_FALLBACK_CONFIDENCE) {
      return true;
    }
    return this.bufferedSamples >= MAX_BUFFER_SAMPLES;
  }

  snapshot(): Float32Array {
    const merged = new Float32Array(this.bufferedSamples);
    let offset = 0;
    for (const { samples } of this.chunks) {
      merged.set(samples, offset);
      offset += samples.length;
    }
    return merged;
  }

  takeChunks(): readonly CapturedChunk[] {
    const copy = [...this.chunks];
    this.chunks.length = 0;
    this.bufferedSamples = 0;
    this.samplesSinceProbe = 0;
    return copy;
  }
}
