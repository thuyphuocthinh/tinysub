import { TranslationLag } from '../domain/bilingual-sync';
import type { SubtitleDisplayPayload } from '../domain/tinyasr.types';

/** Khi hiện cả hai dòng: dòng dịch ở lại câu cũ quá lâu thì cần làm mờ. */
export class OverlayPairing {
  private readonly lag = new TranslationLag();
  private timer: number | null = null;

  /** `onDue`: đã tới lúc làm mờ, vẽ lại dù chưa có chữ mới. */
  constructor(private readonly onDue: () => void) {}

  isStale(caption: string, payload: SubtitleDisplayPayload, bilingual: boolean): boolean {
    this.clearTimer();
    const translation = bilingual ? (payload.translatedLine ?? '') : '';
    const lines = { caption, translation, source: payload.translatedFrom ?? '' };
    const { stale, waitMs } = this.lag.check(lines, performance.now());
    if (waitMs !== null) this.timer = window.setTimeout(this.onDue, waitMs);
    return stale;
  }

  reset(): void {
    this.clearTimer();
    this.lag.reset();
  }

  private clearTimer(): void {
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.timer = null;
  }
}
