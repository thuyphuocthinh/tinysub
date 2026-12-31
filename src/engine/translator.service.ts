import { resolveTranslationPair, type TranslationPair } from '../domain/translation-policy';
import type {
  TinyAsrLanguageCode,
  TranslationEngine,
  TranslationMode,
  TranslationState,
  TranslationTargetLanguage,
} from '../domain/tinyasr.types';
import {
  buildNanoLanguageOptions,
  GeminiNanoTranslator,
  getChromeLanguageModelApi,
  isNanoAvailableStatus,
  isNanoDownloadableStatus,
  prepareGeminiNanoModel,
} from './gemini-nano-translator';

export type ChromeTranslatorAvailability =
  | 'available'
  | 'downloadable'
  | 'downloading'
  | 'unavailable';

export interface ChromeTranslatorInstance {
  readonly translate: (input: string) => Promise<string>;
  readonly destroy?: () => void;
}

export interface ChromeTranslatorStatic {
  readonly availability: (options: TranslationPair) => Promise<ChromeTranslatorAvailability>;
  readonly create: (options: TranslationPair) => Promise<ChromeTranslatorInstance>;
}

const MAX_CACHE_ENTRIES = 160;

export function getChromeTranslatorApi(
  scope: unknown = globalThis,
): ChromeTranslatorStatic | null {
  if (typeof scope !== 'object' || scope === null) return null;
  const candidate = (scope as { Translator?: unknown }).Translator;
  if (typeof candidate !== 'function' && (typeof candidate !== 'object' || candidate === null)) {
    return null;
  }
  const api = candidate as Partial<ChromeTranslatorStatic>;
  if (typeof api.availability !== 'function' || typeof api.create !== 'function') return null;
  return api as ChromeTranslatorStatic;
}

async function prepareChromeTranslatorPack(
  pair: TranslationPair,
  scope: unknown,
): Promise<TranslationState> {
  const api = getChromeTranslatorApi(scope);
  if (!api) return 'unavailable';
  try {
    const status = await api.availability(pair);
    if (status === 'unavailable') return 'unavailable';
    if (status === 'available') return 'ready';
    const instance = await api.create(pair);
    instance.destroy?.();
    return 'ready';
  } catch (error: unknown) {
    console.warn('TinySub translator prepare failed:', error);
    return 'unavailable';
  }
}

export interface TranslationCallOptions {
  readonly mode?: TranslationMode;
  readonly scope?: unknown;
}

/** Gọi trong user click ở Popup/Side Panel: ở chế độ 'fast' chỉ chuẩn bị Translator nhẹ; 'ai' kích hoạt thêm Gemini Nano. */
export async function prepareTranslationPack(
  source: TinyAsrLanguageCode | null,
  target: TranslationTargetLanguage,
  options: TranslationCallOptions = {},
): Promise<TranslationState> {
  const mode = options.mode ?? 'ai';
  const scope = options.scope ?? globalThis;
  const pair = resolveTranslationPair(source, target);
  if (!pair || target === 'off') return 'off';

  if (mode === 'fast') {
    return prepareChromeTranslatorPack(pair, scope);
  }
  const [nanoReady, translatorState] = await Promise.all([
    prepareGeminiNanoModel(target, scope),
    prepareChromeTranslatorPack(pair, scope),
  ]);
  if (nanoReady || translatorState === 'ready') return 'ready';
  return 'unavailable';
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

  if (mode === 'ai') {
    const nanoApi = getChromeLanguageModelApi(scope);
    if (nanoApi) {
      const langOpts = buildNanoLanguageOptions(target);
      const nanoStatus = await nanoApi.availability(langOpts).catch(() => 'unavailable' as const);
      if (isNanoAvailableStatus(nanoStatus)) return 'ready';
      if (isNanoDownloadableStatus(nanoStatus)) return 'needs_download';
    }
  }

  const api = getChromeTranslatorApi(scope);
  if (!api) return 'unavailable';
  try {
    const status = await api.availability(pair);
    if (status === 'available') return 'ready';
    if (status === 'downloadable' || status === 'downloading') return 'needs_download';
    return 'unavailable';
  } catch (error: unknown) {
    console.warn('TinySub translator availability failed:', error);
    return 'unavailable';
  }
}

async function initChromeTranslator(
  pair: TranslationPair,
  scope: unknown,
): Promise<{
  readonly state: 'ready' | 'needs_download' | 'unavailable';
  readonly instance: ChromeTranslatorInstance | null;
}> {
  const api = getChromeTranslatorApi(scope);
  if (!api) return { state: 'unavailable', instance: null };
  try {
    const status = await api.availability(pair);
    if (status === 'unavailable') return { state: 'unavailable', instance: null };
    if (status === 'downloadable' || status === 'downloading') {
      return { state: 'needs_download', instance: null };
    }
    const instance = await api.create(pair);
    return { state: 'ready', instance };
  } catch (error: unknown) {
    console.warn('TinySub translator init failed:', error);
    return { state: 'unavailable', instance: null };
  }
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

    if (mode === 'fast') {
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
      return chromeRes.state;
    }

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

  dispose(): void {
    this.configSeq++;
    this.nano.dispose();
    this.fallback?.destroy?.();
    this.fallback = null;
    this.activeKey = null;
    this.activeEngine = 'none';
    this.cache.clear();
  }

  private remember(source: string, translated: string): void {
    if (this.cache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = this.cache.keys().next().value;
      if (typeof oldestKey === 'string') this.cache.delete(oldestKey);
    }
    this.cache.set(source, translated);
  }
}
