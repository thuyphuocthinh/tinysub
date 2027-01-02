import { chooseSense, confirmMarked, joinTranslations, markJapaneseWord } from '../domain/japanese-meaning';
import { resolveTranslationPair } from '../domain/translation-policy';
import { pickMeaning, type LinePiece, type WordEntry } from '../domain/word-lookup';
import {
  getChromeTranslatorApi,
  inspectChromePairState,
  prepareChromeTranslatorPack,
  type ChromeTranslatorInstance,
} from './chrome-translator.adapter';
import type { LineMeaning } from './word-translator';

interface Translators {
  readonly toEnglish: ChromeTranslatorInstance;
  readonly toVietnamese: ChromeTranslatorInstance;
}

type Opened = { readonly state: 'ready'; readonly tools: Translators } | { readonly state: 'needs_download' | 'unavailable' };

const WHOLE = resolveTranslationPair('ja', 'vi');
const TO_ENGLISH = resolveTranslationPair('ja', 'en');
const TO_VIETNAMESE = resolveTranslationPair('en', 'vi');

/**
 * Hỏi gói Nhật - Việt chứ không hỏi riêng từng chặng: Chrome báo chặng Nhật - Anh là chưa tải,
 * dù gói Nhật - Việt đang dùng đã có sẵn nó.
 */
async function openTranslators(): Promise<Opened> {
  const api = getChromeTranslatorApi();
  if (!api || !WHOLE || !TO_ENGLISH || !TO_VIETNAMESE) return { state: 'unavailable' };
  const state = await inspectChromePairState(api, WHOLE);
  if (state !== 'ready') return { state: state === 'needs_download' ? state : 'unavailable' };
  const [toEnglish, toVietnamese] = await Promise.all([api.create(TO_ENGLISH), api.create(TO_VIETNAMESE)]);
  return { state: 'ready', tools: { toEnglish, toVietnamese } };
}

/** Nghĩa tiếng Việt của từ tiếng Nhật: câu chọn nghĩa nào trong từ điển, rồi dịch đúng nghĩa đó. */
export class JapaneseWordTranslator {
  private opening: Promise<Opened> | null = null;

  async findMeaning(line: string, piece: LinePiece, entry: WordEntry | null): Promise<LineMeaning> {
    try {
      const opened = await this.open();
      if (opened.state !== 'ready') return opened;
      return await this.translate(opened.tools, line, piece, entry);
    } catch (error: unknown) {
      console.warn('[TinySub] Japanese word translation failed:', error);
      this.close();
      return { state: 'unavailable' };
    }
  }

  /** Phải gọi ngay khi người dùng bấm: Chrome chỉ cho tải gói dịch lúc đó. */
  async download(): Promise<boolean> {
    this.close();
    return WHOLE !== null && (await prepareChromeTranslatorPack(WHOLE, globalThis)) === 'ready';
  }

  close(): void {
    const { opening } = this;
    this.opening = null;
    const release = (opened: Opened): void => {
      if (opened.state !== 'ready') return;
      opened.tools.toEnglish.destroy?.();
      opened.tools.toVietnamese.destroy?.();
    };
    opening?.then(release, () => undefined);
  }

  private async translate(tools: Translators, line: string, piece: LinePiece, entry: WordEntry | null): Promise<LineMeaning> {
    const { toEnglish, toVietnamese } = tools;
    if (!entry) {
      const alone = await toVietnamese.translate(await toEnglish.translate(piece.text));
      return { state: 'ready', text: joinTranslations([alone]) };
    }
    const englishLine = await toEnglish.translate(markJapaneseWord(line, piece));
    const chosen = chooseSense(entry.senses, englishLine);
    if (!chosen) return { state: 'ready', text: null };
    const translations: string[] = [];
    for (const gloss of chosen.glosses) translations.push(await toVietnamese.translate(gloss));
    const alone = joinTranslations(translations, chosen.glosses);
    // "sink" đứng một mình bị dịch là "chìm xuống"; nằm trong câu thì ra "bồn rửa".
    const marked = confirmMarked(englishLine, chosen, entry.senses);
    const inLine = marked && pickMeaning(marked, await toVietnamese.translate(englishLine), '');
    return { state: 'ready', text: inLine || alone, senseIndex: chosen.index };
  }

  private async open(): Promise<Opened> {
    this.opening ??= openTranslators();
    const { opening } = this;
    const result = await opening;
    // Chưa mở được thì lần bấm sau thử lại, vì gói dịch có thể vừa tải xong.
    if (result.state !== 'ready' && this.opening === opening) this.opening = null;
    return result;
  }
}
