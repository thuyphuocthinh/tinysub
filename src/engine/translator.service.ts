import {
  COMMON_SOURCE_LANG,
  resolveTranslationPair,
  type TranslationPair,
} from '../domain/translation-policy';
import type {
  TinyAsrLanguageCode,
  TranslationEngine,
  TranslationMode,
  TranslationState,
  TranslationTargetLanguage,
} from '../domain/tinyasr.types';
import {
  getChromeTranslatorApi,
  initChromeTranslator,
  inspectChromePairState,
  prepareChromeTranslatorPack,
  type ChromeTranslatorAvailability,
  type ChromeTranslatorInstance,
  type ChromeTranslatorStatic,
} from './chrome-translator.adapter';
import {
  buildNanoLanguageOptions,
  GeminiNanoTranslator,
  getChromeLanguageModelApi,
  isNanoAvailableStatus,
  isNanoDownloadableStatus,
  isNanoSupportedSource,
  prepareGeminiNanoModel,
} from './gemini-nano-translator';

export {
  getChromeTranslatorApi,
  type ChromeTranslatorAvailability,
  type ChromeTranslatorInstance,
  type ChromeTranslatorStatic,
};

const MAX_CACHE_ENTRIES = 160;

export interface TranslationCallOptions {
  readonly mode?: TranslationMode;
  readonly scope?: unknown;
}

/** Gọi trong user click ở Popup/Side Panel: hỗ trợ tự nối cầu qua tiếng Anh (ví dụ ja → en → vi) khi Chrome không có cặp trực tiếp. */
export async function prepareTranslationPack(
  source: TinyAsrLanguageCode | null,
  target: TranslationTargetLanguage,
  options: TranslationCallOptions = {},
): Promise<TranslationState> {
  const mode = options.mode ?? 'ai';
  const scope = options.scope ?? globalThis;
  const pair = resolveTranslationPair(source, target);
  if (!pair || target === 'off') return 'off';

  const translatorState = await prepareChromeTranslatorPack(pair, scope);
  const srcLang = source ?? undefined;
  const allowNanoFirst = mode === 'ai' && source !== null && isNanoSupportedSource(source);
  if (!allowNanoFirst) {
    if (translatorState === 'ready') return 'ready';
    return (await prepareGeminiNanoModel(target, scope, srcLang)) ? 'ready' : 'unavailable';
  }
  const nanoReady = await prepareGeminiNanoModel(target, scope, srcLang);
  if (nanoReady || translatorState === 'ready') return 'ready';
  return 'unavailable';
}

/** Gọi trong user click, trước khi biết video nói tiếng gì. Chỉ tải gói dịch nhẹ, không đụng tới gói AI. */
export async function prefetchCommonPack(
  target: TranslationTargetLanguage,
  scope: unknown = globalThis,
): Promise<void> {
  const pair = resolveTranslationPair(COMMON_SOURCE_LANG, target);
  if (pair) await prepareChromeTranslatorPack(pair, scope);
}

/** Máy yếu, trình duyệt không kèm AI hoặc ngôn ngữ chưa hỗ trợ thì không nên mời chọn AI. */
export async function canUseAiTranslation(
  source: TinyAsrLanguageCode | null,
  target: TranslationTargetLanguage,
  scope: unknown = globalThis,
): Promise<boolean> {
  const api = getChromeLanguageModelApi(scope);
  if (!api || target === 'off') return false;
  if (source !== null && !isNanoSupportedSource(source)) return false;
  const options = buildNanoLanguageOptions(target, source ?? undefined);
  const status = await api.availability(options).catch(() => 'unavailable' as const);
  return isNanoAvailableStatus(status) || isNanoDownloadableStatus(status);
}

export async function inspectTranslationState(
  source: TinyAsrLanguageCode | null,
  target: TranslationTargetLanguage,
  options: TranslationCallOptions = {},
): Promise<TranslationState> {
  const mode = options.mode ?? 'ai';
  const scope = options.scope ?? globalThis;
  const pair = resolveTranslationPair(source, target);
  if (!pair || target === 'off') return 'off';

  if (mode === 'ai' && source !== null && isNanoSupportedSource(source)) {
    const nanoApi = getChromeLanguageModelApi(scope);
    if (nanoApi) {
      const langOpts = buildNanoLanguageOptions(target, source);
      const nanoStatus = await nanoApi.availability(langOpts).catch(() => 'unavailable' as const);
      if (isNanoAvailableStatus(nanoStatus)) return 'ready';
      if (isNanoDownloadableStatus(nanoStatus)) return 'needs_download';
    }
  }

  const api = getChromeTranslatorApi(scope);
  if (!api) return 'unavailable';
  return inspectChromePairState(api, pair);
}

export class OnDeviceTranslatorService {
  private readonly nano: GeminiNanoTranslator;
  private fallback: ChromeTranslatorInstance | null = null;
  private activeKey: string | null = null;
  private activeEngine: TranslationEngine = 'none';
  private configSeq = 0;
  private readonly cache = new Map<string, string>();

  constructor(private readonly scope: unknown = globalThis) {
    this.nano = new GeminiNanoTranslator(scope);
  }

  getActiveEngine(): TranslationEngine {
    return this.activeEngine;
  }

  async configure(
    source: TinyAsrLanguageCode | null,
    target: TranslationTargetLanguage,
    mode: TranslationMode = 'ai',
  ): Promise<TranslationState> {
    const pair = resolveTranslationPair(source, target);
    if (!pair || !source || target === 'off') {
      this.dispose();
      return 'off';
    }
    const pairKey = `${source}->${target}:${mode}`;
    if (this.activeKey === pairKey && this.activeEngine !== 'none') return 'ready';

    this.dispose();
    const seq = this.configSeq;
    const useNanoFirst = mode === 'ai' && isNanoSupportedSource(source);
    if (!useNanoFirst) return this.configureFastMode(source, target, pair, pairKey, seq);
    return this.configureAiMode(source, target, pair, pairKey, seq);
  }

  async translate(text: string): Promise<string> {
    const clean = text.trim();
    if (!clean || this.activeEngine === 'none') return '';
    const cached = this.cache.get(clean);
    if (cached !== undefined) return cached;

    let translated = '';
    if (this.nano.isReady()) {
      try {
        translated = await this.nano.translate(clean);
      } catch (error: unknown) {
        console.warn('TinySub nano translate failed, using fallback:', error);
      }
    }
    if (!translated && this.fallback) {
      try {
        translated = (await this.fallback.translate(clean)).trim();
      } catch (error: unknown) {
        console.warn('TinySub fallback translate skipped:', error);
      }
    }
    if (!translated) return '';
    this.remember(clean, translated);
    return translated;
  }

  /** Dịch cho Side Panel history ưu tiên cache / Chrome Translator (~15ms) để không tranh hàng đợi Gemini Nano của Overlay live. */
  async translateForHistory(text: string): Promise<string> {
    const clean = text.trim();
    if (!clean || this.activeEngine === 'none') return '';
    const cached = this.cache.get(clean);
    if (cached !== undefined) return cached;

    if (this.fallback) {
      try {
        const fast = (await this.fallback.translate(clean)).trim();
        if (fast) {
          this.remember(clean, fast);
          return fast;
        }
      } catch (error: unknown) {
        console.warn('TinySub history fast translate skipped:', error);
      }
    }
    return this.translate(clean);
  }

  dispose(): void {
    this.configSeq++;
    this.nano.dispose();
    this.fallback?.destroy?.();
    this.fallback = null;
    this.activeKey = null;
    this.activeEngine = 'none';
    this.cache.clear();
  }

  private async configureFastMode(
    source: TinyAsrLanguageCode,
    target: TinyAsrLanguageCode,
    pair: TranslationPair,
    pairKey: string,
    seq: number,
  ): Promise<TranslationState> {
    const chromeRes = await initChromeTranslator(pair, this.scope);
    if (seq !== this.configSeq) {
      chromeRes.instance?.destroy?.();
      return 'off';
    }
    if (chromeRes.state === 'ready') {
      this.fallback = chromeRes.instance;
      this.activeEngine = 'translator';
      this.activeKey = pairKey;
      return 'ready';
    }
    if (chromeRes.state === 'needs_download') return 'needs_download';
    const nanoState = await this.nano.configure(source, target);
    if (seq !== this.configSeq) return 'off';
    if (nanoState === 'ready') {
      this.activeEngine = 'nano';
      this.activeKey = pairKey;
      return 'ready';
    }
    return nanoState === 'needs_download' ? 'needs_download' : 'unavailable';
  }

  private async configureAiMode(
    source: TinyAsrLanguageCode,
    target: TinyAsrLanguageCode,
    pair: TranslationPair,
    pairKey: string,
    seq: number,
  ): Promise<TranslationState> {
    const [nanoState, chromeRes] = await Promise.all([
      this.nano.configure(source, target),
      initChromeTranslator(pair, this.scope),
    ]);
    if (seq !== this.configSeq) {
      chromeRes.instance?.destroy?.();
      return 'off';
    }
    this.fallback = chromeRes.instance;
    if (nanoState === 'ready') {
      this.activeEngine = 'nano';
      this.activeKey = pairKey;
      return 'ready';
    }
    if (chromeRes.state === 'ready') {
      this.activeEngine = 'translator';
      this.activeKey = pairKey;
      return 'ready';
    }
    if (nanoState === 'needs_download' || chromeRes.state === 'needs_download') {
      return 'needs_download';
    }
    return 'unavailable';
  }

  private remember(source: string, translated: string): void {
    if (this.cache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = this.cache.keys().next().value;
      if (typeof oldestKey === 'string') this.cache.delete(oldestKey);
    }
    this.cache.set(source, translated);
  }
}
