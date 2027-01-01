const KEEP_MS = 120_000;
const MAX_PLAUSIBLE_STRETCH = 4;

export interface VideoSample {
  /** Giờ thật lúc ghi. */
  readonly at: number;
  readonly currentTime: number;
  /** 0 khi video đang đứng yên. */
  readonly rate: number;
}

export interface VideoTimes {
  /** Vị trí video ứng với từng mốc giờ đã hỏi, đúng thứ tự. */
  readonly seconds: readonly number[];
  readonly seekable: boolean;
}

export interface CueTiming {
  readonly startSec: number;
  readonly endSec: number;
  readonly seekable: boolean;
}

/** Nhớ video ở đâu trong hai phút gần nhất, kể cả khi người xem dừng, tua hay đổi tốc độ. */
export class VideoTimeline {
  private samples: VideoSample[] = [];

  record(sample: VideoSample): void {
    this.samples.push(sample);
    const firstRecent = this.samples.findIndex((item) => item.at >= sample.at - KEEP_MS);
    // Giữ thêm một mẫu trước mốc đó để vẫn biết video đứng yên từ trước.
    if (firstRecent > 1) this.samples = this.samples.slice(firstRecent - 1);
  }

  /** Trình phát nạp video khác: vị trí của video cũ không còn ý nghĩa. */
  reset(): void {
    this.samples = [];
  }

  timeAt(at: number): number | null {
    const sample = this.samples.filter((item) => item.at <= at).at(-1);
    if (!sample) return this.samples[0]?.currentTime ?? null;
    return sample.currentTime + (sample.rate * (at - sample.at)) / 1_000;
  }
}

/** Người xem tua giữa câu thì hai đầu câu không còn liền nhau: tính lùi từ lúc câu nói xong. */
export function resolveCueTiming(
  startSec: number,
  endSec: number,
  spokenSec: number,
  seekable: boolean,
): CueTiming {
  const length = endSec - startSec;
  const plausible = length > 0 && length <= spokenSec * MAX_PLAUSIBLE_STRETCH;
  const start = plausible ? startSec : endSec - spokenSec;
  return { startSec: Math.max(0, start), endSec: Math.max(0, endSec), seekable };
}
