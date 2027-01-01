import { BilingualSync } from '../domain/bilingual-sync';
import type { SubtitleDisplayPayload } from '../domain/tinyasr.types';

/** Hiện cả hai dòng thì dòng gốc chờ dòng dịch một chút để cùng sang câu mới. */
export class OverlayPairing {
  private readonly sync = new BilingualSync();
  private timer: number | null = null;

  /** `onDue`: đã chờ đủ, vẽ lại dù chưa có chữ mới. */
  constructor(private readonly onDue: () => void) {}

  resolve(
    payload: SubtitleDisplayPayload,
    bilingual: boolean,
  ): { readonly caption: string; readonly stale: boolean } {
    this.clearTimer();
    const caption = payload.liveLine || payload.committedLine;
    const translation = bilingual ? (payload.translatedLine ?? '') : '';
    const lines = { caption, translation, source: payload.translatedFrom ?? '' };
    const next = this.sync.advance(lines, performance.now());
    if (next.waitMs !== null) this.timer = window.setTimeout(this.onDue, next.waitMs);
    return next;
  }

  reset(): void {
    this.clearTimer();
    this.sync.reset();
  }

  private clearTimer(): void {
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.timer = null;
  }
}
