/** Giữ dòng gốc và dòng dịch cùng nói về một câu: dòng gốc chờ một chút khi bản dịch chưa kịp. */

const WIDE_CHAR_REGEX = /[\u3040-\u30ff\u3400-\u9fff]/;
const HANGUL_REGEX = /[\uac00-\ud7af]/;
const NON_CONTENT_REGEX = /[^\p{L}\p{N}]+/gu;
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

function normalize(text: string): string {
  return text.toLowerCase().replace(NON_CONTENT_REGEX, '');
}

/** Số chữ liền nhau đủ để chắc hai đoạn là cùng một chỗ chứ không chỉ trùng vài từ hay gặp. */
function matchLength(text: string): number {
  if (WIDE_CHAR_REGEX.test(text)) return 4;
  return HANGUL_REGEX.test(text) ? 5 : 11;
}

/** Bộ nhận diện hay sửa vài từ, nên chỉ cần một đoạn ngắn của dòng gốc có trong phần đã dịch. */
export function isTranslationBehind(caption: string, source: string): boolean {
  const shown = normalize(caption);
  const translated = normalize(source);
  if (!shown || !translated) return false;
  const size = Math.min(matchLength(shown), shown.length, translated.length);
  for (let at = 0; at + size <= shown.length; at++) {
    if (translated.includes(shown.slice(at, at + size))) return false;
  }
  return true;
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
