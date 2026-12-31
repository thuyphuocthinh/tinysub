import {
  dropFalseStops,
  getCommittedGrowth,
  isSameToken,
  stripTrailingPunctuation,
  toCaptionTokens,
} from './caption-tokens';
import type { TinyAsrWord } from './tinyasr.types';
import type { LiveTranscriptState } from './transcript.store';

function countAgreed(a: readonly TinyAsrWord[], b: readonly TinyAsrWord[]): number {
  let count = 0;
  while (count < a.length && isSameToken(a[count], b[count])) count++;
  return count;
}

/**
 * Chỉ giữ lại từ cuối cùng: đó là từ hay bị sửa nhất, giữ thêm thì phụ đề trễ thấy rõ
 * mà gần như không bớt nhảy chữ. Tiếng viết liền có "từ" rất ngắn nên giữ hai.
 */
const MAX_HELD_TOKENS = 1;
const MAX_HELD_UNSPACED_TOKENS = 2;

/**
 * ASR đoán lại cả câu mỗi vài trăm mili giây và 1–2 từ cuối thường sai.
 * Chỉ cho hiện những từ mà hai lần đoán liên tiếp giống nhau để chữ đã hiện ít bị sửa.
 */
export class OpenWordStabilizer {
  private committed: readonly TinyAsrWord[] = [];
  private previous: readonly TinyAsrWord[] = [];
  private shown = 0;
  private lang = 'en';

  setLanguage(lang: string): void {
    this.lang = lang || 'en';
  }

  reset(): void {
    this.committed = [];
    this.previous = [];
    this.shown = 0;
  }

  apply(state: LiveTranscriptState): LiveTranscriptState {
    this.rebase(state.committed);
    const guess = dropFalseStops(toCaptionTokens([...state.open, ...state.tail], this.lang));
    const agreed = countAgreed(this.previous, guess);
    // Từ đã hiện mà bị sửa thì thay tại chỗ, không rút chữ lại rồi hiện lại.
    const maxHeld = guess.at(-1)?.join ? MAX_HELD_UNSPACED_TOKENS : MAX_HELD_TOKENS;
    this.shown = Math.max(
      agreed,
      guess.length - maxHeld,
      Math.min(this.shown, guess.length),
    );
    this.previous = guess;
    const open = stripTrailingPunctuation(guess.slice(0, this.shown));
    return { committed: state.committed, open, tail: [] };
  }

  /** Khi một phần được chốt, phần còn lại vẫn là những từ đã thấy: chỉ dời mốc đếm. */
  private rebase(committed: readonly TinyAsrWord[]): void {
    const growth = getCommittedGrowth(this.committed, committed);
    this.committed = committed;
    if (growth === null) {
      this.previous = [];
      this.shown = 0;
      return;
    }
    const settled = toCaptionTokens(growth, this.lang).length;
    this.previous = this.previous.slice(settled);
    this.shown = Math.max(0, this.shown - settled);
  }
}
