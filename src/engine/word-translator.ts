import { resolveTranslationPair } from '../domain/translation-policy';
import { markWord, pickMeaning, type LinePiece } from '../domain/word-lookup';
import {
  initChromeTranslator,
  prepareChromeTranslatorPack,
  type TranslatorInitResult,
} from './chrome-translator.adapter';

export type LineMeaning =
  | { readonly state: 'ready'; readonly text: string | null; /** Nghĩa nào trong từ điển đã được chọn. */ readonly senseIndex?: number }
  | { readonly state: 'needs_download' | 'unavailable' };

const PAIR = resolveTranslationPair('en', 'vi');

/** Bộ dịch riêng cho việc tra từ, để không chen vào bộ dịch của phụ đề đang chạy. */
export class WordTranslator {
  private opening: Promise<TranslatorInitResult> | null = null;

  async findMeaning(line: string, piece: LinePiece): Promise<LineMeaning> {
    const { state, instance } = await this.open();
    if (state !== 'ready' || !instance) return { state: state === 'needs_download' ? state : 'unavailable' };
    try {
      const alone = await instance.translate(piece.text.toLowerCase());
      const marked = await instance.translate(markWord(line, piece));
      return { state: 'ready', text: pickMeaning(piece.text, marked, alone) };
    } catch (error: unknown) {
      console.warn('[TinySub] Word translation failed:', error);
      this.close();
      return { state: 'unavailable' };
    }
  }

  /** Phải gọi ngay khi người dùng bấm: Chrome chỉ cho tải gói dịch lúc đó. */
  async download(): Promise<boolean> {
    this.close();
    return PAIR !== null && (await prepareChromeTranslatorPack(PAIR, globalThis)) === 'ready';
  }

  close(): void {
    const { opening } = this;
    this.opening = null;
    void opening?.then(({ instance }) => instance?.destroy?.());
  }

  private async open(): Promise<TranslatorInitResult> {
    if (!PAIR) return { state: 'unavailable', instance: null };
    this.opening ??= initChromeTranslator(PAIR, globalThis);
    const { opening } = this;
    const result = await opening;
    // Chưa mở được thì lần bấm sau thử lại, vì gói dịch có thể vừa tải xong.
    if (result.state !== 'ready' && this.opening === opening) this.opening = null;
    return result;
  }
}
