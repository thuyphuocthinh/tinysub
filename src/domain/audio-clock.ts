import type { TinyAsrStreamEvent } from './tinyasr.types';

/** Chênh ít hơn mức này chỉ là âm thanh tới sớm muộn thất thường, không phải quãng bị bỏ qua. */
const MAX_JITTER_MS = 250;

interface ClockSegment {
  readonly startSec: number;
  readonly startedAt: number;
}

/**
 * Đổi mốc giây của bộ nhận diện thành giờ thật lúc câu được nói. Bộ nhận diện chỉ đếm phần âm thanh
 * nó nhận được, nên mỗi quãng bị bỏ qua (chẳng hạn lúc tải gói ngôn ngữ) mở ra một đoạn mới.
 */
export class AudioClock {
  private readonly segments: ClockSegment[] = [];
  private elapsedSec = 0;

  /** `capturedAt` là giờ thật lúc thu xong mẫu cuối của đoạn âm thanh. */
  advance(durationSec: number, capturedAt: number): void {
    const startedAt = capturedAt - durationSec * 1_000;
    const expected = this.toWallClock(this.elapsedSec);
    if (expected === null || Math.abs(startedAt - expected) > MAX_JITTER_MS) {
      this.segments.push({ startSec: this.elapsedSec, startedAt });
    }
    this.elapsedSec += durationSec;
  }

  toWallClock(sessionSec: number): number | null {
    const started = this.segments.filter((item) => item.startSec <= sessionSec);
    const segment = started.at(-1) ?? this.segments[0];
    if (!segment) return null;
    return segment.startedAt + (sessionSec - segment.startSec) * 1_000;
  }

  stamp(events: readonly TinyAsrStreamEvent[]): readonly TinyAsrStreamEvent[] {
    return events.map((event) => {
      if (event.type !== 'commit') return event;
      const words = event.words.map((word) => {
        const spokenEndAt = word.end === undefined ? null : this.toWallClock(word.end);
        return spokenEndAt === null ? word : { ...word, spokenEndAt };
      });
      return { ...event, words };
    });
  }
}
