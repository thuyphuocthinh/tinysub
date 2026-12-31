import { TINYASR_TARGET_SAMPLE_RATE } from './tinyasr.types';

export const PCM_CHUNK_SAMPLES = 640; // 40 ms @ 16 kHz

export class Pcm16kResampler {
  private readonly ratio: number;
  private readonly chunkSize: number;
  private phase = 0;
  private prevRaw = 0;
  private prevFiltered = 0;
  private pending: number[] = [];

  constructor(inputSampleRate: number, chunkSize = PCM_CHUNK_SAMPLES) {
    if (!Number.isFinite(inputSampleRate) || inputSampleRate <= 0) {
      throw new Error(`Invalid input sample rate: ${inputSampleRate}`);
    }
    this.ratio = inputSampleRate / TINYASR_TARGET_SAMPLE_RATE;
    this.chunkSize = chunkSize;
  }

  push(input: Float32Array): Float32Array[] {
    if (input.length === 0) return [];
    const filtered = this.lowPassFilter(input);
    this.interpolate(filtered);
    this.prevRaw = input[input.length - 1] ?? 0;
    this.prevFiltered = filtered[filtered.length - 1] ?? 0;
    return this.drainChunks();
  }

  flush(): Float32Array | null {
    if (this.pending.length === 0) return null;
    const tail = Float32Array.from(this.pending);
    this.pending = [];
    return tail;
  }

  private lowPassFilter(input: Float32Array): Float32Array {
    if (this.ratio < 2) return input;
    const length = input.length;
    const filtered = new Float32Array(length);
    for (let i = 0; i < length; i++) {
      const left = i > 0 ? (input[i - 1] ?? 0) : this.prevRaw;
      const center = input[i] ?? 0;
      const right = i + 1 < length ? (input[i + 1] ?? center) : center;
      filtered[i] = (left + center + right) / 3;
    }
    return filtered;
  }

  private interpolate(filtered: Float32Array): void {
    const length = filtered.length;
    let position = this.phase;
    while (position < length - 1) {
      const baseIndex = Math.floor(position);
      const fraction = position - baseIndex;
      const sampleA = baseIndex < 0 ? this.prevFiltered : (filtered[baseIndex] ?? 0);
      const sampleB = filtered[baseIndex + 1] ?? sampleA;
      this.pending.push(sampleA + (sampleB - sampleA) * fraction);
      position += this.ratio;
    }
    this.phase = position - length;
  }

  private drainChunks(): Float32Array[] {
    const chunks: Float32Array[] = [];
    while (this.pending.length >= this.chunkSize) {
      chunks.push(Float32Array.from(this.pending.splice(0, this.chunkSize)));
    }
    return chunks;
  }
}
