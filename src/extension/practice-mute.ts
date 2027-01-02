import type { CommittedSpeechChunk } from '../domain/tinyasr.types';

/** Đủ lâu để câu đang nói dở được chốt như khi người nói ngừng. */
const SETTLE_MS = 3_000;

interface MutedSpan {
  readonly from: number;
  /** Vô cực là vẫn đang luyện. */
  readonly to: number;
}

/** Trong lúc luyện thì bỏ qua âm thanh: câu lặp lại không được nhận diện thêm lần nào. */
export class PracticeMute {
  private span: MutedSpan | null = null;

  set(muted: boolean, nowMs: number): void {
    const isMuted = this.span?.to === Infinity;
    if (muted === isMuted) return;
    this.span = { from: muted ? nowMs : (this.span?.from ?? nowMs), to: muted ? Infinity : nowMs };
  }

  /** Lúc đầu gửi im lặng để chốt câu dở, sau đó thì không gửi gì cho máy nghỉ. */
  pass(samples: Float32Array, nowMs: number): Float32Array | null {
    if (this.span?.to !== Infinity) return samples;
    return nowMs - this.span.from < SETTLE_MS ? samples.fill(0) : null;
  }

  /** Bộ nhận diện hay kéo chữ cuối sang đoạn im lặng, lúc đó video đã nhảy tới câu đang luyện. */
  trim(chunks: readonly CommittedSpeechChunk[]): readonly CommittedSpeechChunk[] {
    const { span } = this;
    if (!span) return chunks;
    return chunks.flatMap((chunk) => {
      const { text, startAt, endAt } = chunk;
      if (endAt <= span.from || endAt > span.to) return [chunk];
      return startAt < span.from ? [{ text, startAt, endAt: span.from }] : [];
    });
  }
}
