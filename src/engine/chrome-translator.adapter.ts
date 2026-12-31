import type { TranslationPair } from '../domain/translation-policy';
import type { TranslationState } from '../domain/tinyasr.types';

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

export interface TranslatorInitResult {
  readonly state: 'ready' | 'needs_download' | 'unavailable';
  readonly instance: ChromeTranslatorInstance | null;
}

const PIVOT_LANG = 'en';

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

function getPivotPairs(pair: TranslationPair): readonly [TranslationPair, TranslationPair] | null {
  if (pair.sourceLanguage === PIVOT_LANG || pair.targetLanguage === PIVOT_LANG) return null;
  return [
    { sourceLanguage: pair.sourceLanguage, targetLanguage: PIVOT_LANG },
    { sourceLanguage: PIVOT_LANG, targetLanguage: pair.targetLanguage },
  ];
}

async function prepareSingleChromePair(
  api: ChromeTranslatorStatic,
  pair: TranslationPair,
): Promise<TranslationState> {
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

export async function prepareChromeTranslatorPack(
  pair: TranslationPair,
  scope: unknown,
): Promise<TranslationState> {
  const api = getChromeTranslatorApi(scope);
  if (!api) return 'unavailable';
  const direct = await prepareSingleChromePair(api, pair);
  if (direct === 'ready') return 'ready';

  const pivot = getPivotPairs(pair);
  if (!pivot) return 'unavailable';
  const [leg1, leg2] = await Promise.all([
    prepareSingleChromePair(api, pivot[0]),
    prepareSingleChromePair(api, pivot[1]),
  ]);
  return leg1 === 'ready' && leg2 === 'ready' ? 'ready' : 'unavailable';
}

export async function inspectChromePairState(
  api: ChromeTranslatorStatic,
  pair: TranslationPair,
): Promise<TranslationState> {
  try {
    const status = await api.availability(pair);
    if (status === 'available') return 'ready';
    if (status === 'downloadable' || status === 'downloading') return 'needs_download';
  } catch (error: unknown) {
    console.warn('TinySub translator availability failed:', error);
    return 'unavailable';
  }

  const pivot = getPivotPairs(pair);
  if (!pivot) return 'unavailable';
  try {
    const [s1, s2] = await Promise.all([api.availability(pivot[0]), api.availability(pivot[1])]);
    if (s1 === 'unavailable' || s2 === 'unavailable') return 'unavailable';
    if (s1 === 'available' && s2 === 'available') return 'ready';
    return 'needs_download';
  } catch (error: unknown) {
    console.warn('TinySub pivot translator availability failed:', error);
    return 'unavailable';
  }
}

async function initSingleChromePair(
  api: ChromeTranslatorStatic,
  pair: TranslationPair,
): Promise<TranslatorInitResult> {
  try {
    const status = await api.availability(pair);
    if (status === 'unavailable') return { state: 'unavailable', instance: null };
    if (status === 'downloadable' || status === 'downloading') {
      return { state: 'needs_download', instance: null };
    }
    return { state: 'ready', instance: await api.create(pair) };
  } catch (error: unknown) {
    console.warn('TinySub translator init failed:', error);
    return { state: 'unavailable', instance: null };
  }
}

export async function initChromeTranslator(
  pair: TranslationPair,
  scope: unknown,
): Promise<TranslatorInitResult> {
  const api = getChromeTranslatorApi(scope);
  if (!api) return { state: 'unavailable', instance: null };

  const direct = await initSingleChromePair(api, pair);
  if (direct.state !== 'unavailable') return direct;

  const pivot = getPivotPairs(pair);
  if (!pivot) return direct;
  const [first, second] = await Promise.all([
    initSingleChromePair(api, pivot[0]),
    initSingleChromePair(api, pivot[1]),
  ]);
  if (first.state === 'ready' && second.state === 'ready' && first.instance && second.instance) {
    const legA = first.instance;
    const legB = second.instance;
    return {
      state: 'ready',
      instance: {
        translate: async (input: string) => {
          const mid = (await legA.translate(input)).trim();
          return mid ? legB.translate(mid) : '';
        },
        destroy: () => {
          legA.destroy?.();
          legB.destroy?.();
        },
      },
    };
  }
  first.instance?.destroy?.();
  second.instance?.destroy?.();
  if (first.state === 'unavailable' || second.state === 'unavailable') {
    return { state: 'unavailable', instance: null };
  }
  return { state: 'needs_download', instance: null };
}
