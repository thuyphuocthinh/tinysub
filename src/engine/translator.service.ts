import { resolveTranslationPair, type TranslationPair } from '../domain/translation-policy';
import type {
  TinyAsrLanguageCode,
  TranslationState,
  TranslationTargetLanguage,
} from '../domain/tinyasr.types';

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

/** Gọi trực tiếp bên trong user click gesture ở Popup hoặc Side Panel để kích tải gói dịch trên máy. */
export async function prepareTranslationPack(
  source: TinyAsrLanguageCode | null,
  target: TranslationTargetLanguage,
  scope: unknown = globalThis,
): Promise<TranslationState> {
  const pair = resolveTranslationPair(source, target);
  if (!pair) return 'off';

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

export async function inspectTranslationState(
  source: TinyAsrLanguageCode | null,
  target: TranslationTargetLanguage,
  scope: unknown = globalThis,
): Promise<TranslationState> {
  const pair = resolveTranslationPair(source, target);
  if (!pair) return 'off';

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

export class OnDeviceTranslatorService {
  private activeKey: string | null = null;
  private instance: ChromeTranslatorInstance | null = null;
  private readonly cache = new Map<string, string>();

  constructor(private readonly scope: unknown = globalThis) {}

  async configure(
    source: TinyAsrLanguageCode | null,
    target: TranslationTargetLanguage,
  ): Promise<TranslationState> {
    const pair = resolveTranslationPair(source, target);
    if (!pair) {
      this.dispose();
      return 'off';
    }

    const pairKey = `${pair.sourceLanguage}->${pair.targetLanguage}`;
    if (this.activeKey === pairKey && this.instance) return 'ready';

    this.dispose();
    const api = getChromeTranslatorApi(this.scope);
    if (!api) return 'unavailable';

    try {
      const status = await api.availability(pair);
      if (status === 'unavailable') return 'unavailable';
      if (status === 'downloadable' || status === 'downloading') return 'needs_download';

      this.instance = await api.create(pair);
      this.activeKey = pairKey;
      return 'ready';
    } catch (error: unknown) {
      console.warn('TinySub translator init failed:', error);
      return 'unavailable';
    }
  }

  async translate(text: string): Promise<string> {
    const clean = text.trim();
    if (!clean || !this.instance) return '';

    const cached = this.cache.get(clean);
    if (cached !== undefined) return cached;

    try {
      const translated = (await this.instance.translate(clean)).trim();
      if (!translated) return '';
      this.remember(clean, translated);
      return translated;
    } catch (error: unknown) {
      console.warn('TinySub translate skipped:', error);
      return '';
    }
  }

  dispose(): void {
    this.instance?.destroy?.();
    this.instance = null;
    this.activeKey = null;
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
