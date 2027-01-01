/** Báo khi dòng dịch đang hiện thuộc về câu trước. Dòng gốc không bao giờ chờ dòng dịch. */

import { getOverlapRatio } from './text-overlap';

/** Bản dịch thường tới trong khoảng này; làm mờ sớm hơn thì dòng dịch chớp ở mỗi câu. */
const STALE_AFTER_MS = 800;

export interface BilingualLines {
  readonly caption: string;
  readonly translation: string;
  /** Phần lời gốc đã sinh ra dòng dịch đang hiện. */
  readonly source: string;
}

export interface TranslationLagState {
  readonly stale: boolean;
  /** Chưa tới lúc làm mờ: kiểm tra lại sau chừng này. */
  readonly waitMs: number | null;
}

/** Bộ nhận diện hay sửa vài từ, nên chỉ cần một đoạn ngắn của dòng gốc có trong phần đã dịch. */
export function isTranslationBehind(caption: string, source: string): boolean {
  return getOverlapRatio(caption, source) === 0;
}

export class TranslationLag {
  private behindSinceMs: number | null = null;

  reset(): void {
    this.behindSinceMs = null;
  }

  check({ caption, translation, source }: BilingualLines, nowMs: number): TranslationLagState {
    if (translation === '' || !isTranslationBehind(caption, source)) {
      this.behindSinceMs = null;
      return { stale: false, waitMs: null };
    }
    this.behindSinceMs ??= nowMs;
    const waitMs = STALE_AFTER_MS - (nowMs - this.behindSinceMs);
    return waitMs > 0 ? { stale: false, waitMs: Math.ceil(waitMs) } : { stale: true, waitMs: null };
  }
}
