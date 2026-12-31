import {
  LANGUAGE_PACKS,
  type TinyAsrLanguageCode,
  type TranslationTargetLanguage,
} from './tinyasr.types';

export interface TranslationPair {
  readonly sourceLanguage: string;
  readonly targetLanguage: string;
}

const SUPPORTED_CODES = new Set<string>(LANGUAGE_PACKS.map((pack) => pack.code));

export const LID_CANDIDATES_CSV = LANGUAGE_PACKS.map((pack) => pack.code).join(',');

const TRANSLATOR_CODE_OVERRIDES: Readonly<Partial<Record<TinyAsrLanguageCode, string>>> = {
  'zh-Hans': 'zh',
};

export function toTranslatorBcp47(code: TinyAsrLanguageCode): string {
  return TRANSLATOR_CODE_OVERRIDES[code] ?? code;
}

export function resolveTranslationPair(
  source: TinyAsrLanguageCode | null,
  target: TranslationTargetLanguage,
): TranslationPair | null {
  if (!source || target === 'off') return null;
  const sourceLanguage = toTranslatorBcp47(source);
  const targetLanguage = toTranslatorBcp47(target);
  if (sourceLanguage === targetLanguage) return null;
  return { sourceLanguage, targetLanguage };
}

export function resolveSupportedLidLanguage(rawCode: string): TinyAsrLanguageCode | null {
  const trimmed = rawCode.trim();
  if (!trimmed) return null;
  if (SUPPORTED_CODES.has(trimmed)) return trimmed as TinyAsrLanguageCode;

  const base = trimmed.split('-')[0]?.toLowerCase() ?? '';
  if (base === 'zh') return 'zh-Hans';
  if (SUPPORTED_CODES.has(base)) return base as TinyAsrLanguageCode;
  return null;
}
