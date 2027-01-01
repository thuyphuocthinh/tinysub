import type { TinyAsrLanguageCode } from './tinyasr.types';

const FRAME_SAMPLES = 640;
const FRAMES_PER_SEC = 25;
const LEVEL_HISTORY_FRAMES = 250;
const QUIET_FRAMES = 5;
const LOUD_PERCENTILE = 0.8;
const MIN_ENERGY = 1e-9;
/** Nhỏ hơn giọng nói ngần này thì chắc chắn là khoảng nghỉ. */
const CLEAR_PAUSE_DB = 25;
/** Gần hết hạn thì chỗ hạ giọng vừa phải cũng đủ để cắt. */
const WEAK_PAUSE_DB = 12;
const SILENCE_SEC = 1;

export interface SpeechWindowRule {
  /** Từ độ dài này bắt đầu tìm chỗ nghỉ rõ để cắt, rồi dễ tính dần tới `relaxedSec`. */
  readonly minSec: number;
  readonly relaxedSec: number;
  /** Không có chỗ nghỉ nào thì vẫn cắt ở đây. */
  readonly maxSec: number;
  /** Khoảng im lặng đặt trước mỗi đoạn để bộ nhận diện không bỏ mấy từ đầu. */
  readonly leadInSec: number;
  /**
   * Bộ nhận diện tự giãn nhịp theo thời gian mỗi lần giải mã. Đoạn ngắn làm nó giải mã quá dày, máy không kịp
   * và phụ đề trễ dần; cho đồng hồ của nó chạy nhanh hơn ngần này lần thì nhịp thưa lại.
   */
  readonly clockSpeed: number;
}

/**
 * Bộ nhận diện giải mã lại cả phần chưa chốt mỗi lần nghe thêm. Với tiếng Nhật, phần đó dài quá khoảng
 * 10 giây là nó bỏ mất nguyên câu đã nghe đúng. Các tiếng khác đo không bị, cắt ngắn chỉ làm kém đi.
 */
const SPEECH_WINDOW_RULES: Partial<Record<TinyAsrLanguageCode, SpeechWindowRule>> = {
  ja: { minSec: 4, relaxedSec: 9, maxSec: 11, leadInSec: 0.5, clockSpeed: 3 },
};

export function getSpeechWindowRule(lang: TinyAsrLanguageCode): SpeechWindowRule | null {
  return SPEECH_WINDOW_RULES[lang] ?? null;
}

function toDecibels(energy: number, count: number): number {
  return 10 * Math.log10(energy / count + MIN_ENERGY);
}

/** Theo dõi độ dài phần chưa chốt và báo lúc nên cắt: ở chỗ nghỉ, tránh cắt giữa từ. */
export class SpeechWindow {
  private readonly levels: number[] = [];
  private frameEnergy = 0;
  private frameCount = 0;
  private openFrames = 0;

  constructor(private readonly rule: SpeechWindowRule) {}

  /** Trả về `true` khi nên cắt ngay sau đoạn âm thanh vừa nghe. */
  hear(samples: Float32Array): boolean {
    let shouldCut = false;
    for (const sample of samples) {
      this.frameEnergy += sample * sample;
      this.frameCount += 1;
      if (this.frameCount === FRAME_SAMPLES) shouldCut = this.closeFrame() || shouldCut;
    }
    return shouldCut;
  }

  /** Phần trước đó đã chốt, chỉ còn `openSec` giây cuối là chưa. */
  settle(openSec: number): void {
    const frames = Math.round(Math.max(0, openSec) * FRAMES_PER_SEC);
    this.openFrames = Math.min(this.openFrames, frames);
  }

  private closeFrame(): boolean {
    this.levels.push(toDecibels(this.frameEnergy, this.frameCount));
    if (this.levels.length > LEVEL_HISTORY_FRAMES) this.levels.shift();
    this.frameEnergy = 0;
    this.frameCount = 0;
    this.openFrames += 1;

    const loud = this.loudLevel();
    if (this.pauseDepth(loud, SILENCE_SEC * FRAMES_PER_SEC) > CLEAR_PAUSE_DB) this.settle(SILENCE_SEC);
    const openSec = this.openFrames / FRAMES_PER_SEC;
    if (openSec < this.rule.minSec) return false;
    return openSec >= this.rule.maxSec || this.pauseDepth(loud, QUIET_FRAMES) >= this.requiredDepth(openSec);
  }

  private loudLevel(): number {
    const sorted = [...this.levels].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length * LOUD_PERCENTILE)] ?? 0;
  }

  private pauseDepth(loud: number, frames: number): number {
    return loud - Math.max(...this.levels.slice(-frames));
  }

  private requiredDepth(openSec: number): number {
    const { minSec, relaxedSec } = this.rule;
    const progress = Math.min(1, (openSec - minSec) / (relaxedSec - minSec));
    return CLEAR_PAUSE_DB + (WEAK_PAUSE_DB - CLEAR_PAUSE_DB) * progress;
  }
}
