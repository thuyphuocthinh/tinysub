/** Giữ dòng gốc và dòng dịch cùng nói về một câu: dòng gốc chờ một chút khi bản dịch chưa kịp. */

import { getOverlapRatio } from './text-overlap';

const MAX_HOLD_MS = 800;

export interface BilingualLines {
  readonly caption: string;
  readonly translation: string;
  /** Phần lời gốc đã sinh ra dòng dịch đang hiện. */
  readonly source: string;
}

export interface SyncedCaption {
  readonly caption: string;
  /** Dòng dịch đang hiện thuộc về câu trước. */
  readonly stale: boolean;
  /** Đang giữ dòng gốc cũ: gọi lại sau chừng này. */
  readonly waitMs: number | null;
}

/** Bộ nhận diện hay sửa vài từ, nên chỉ cần một đoạn ngắn của dòng gốc có trong phần đã dịch. */
export function isTranslationBehind(caption: string, source: string): boolean {
  return getOverlapRatio(caption, source) === 0;
}

export class BilingualSync {
  private shown = '';
  private behindSinceMs: number | null = null;

  reset(): void {
    this.shown = '';
    this.behindSinceMs = null;
  }

  advance({ caption, translation, source }: BilingualLines, nowMs: number): SyncedCaption {
    const isBehind = translation !== '' && isTranslationBehind(caption, source);
    this.behindSinceMs = isBehind ? (this.behindSinceMs ?? nowMs) : null;
    const waitMs = MAX_HOLD_MS - (nowMs - (this.behindSinceMs ?? nowMs));
    if (isBehind && this.shown && waitMs > 0) {
      return { caption: this.shown, stale: false, waitMs: Math.ceil(waitMs) };
    }
    this.shown = caption;
    return { caption, stale: isBehind, waitMs: null };
  }
}
