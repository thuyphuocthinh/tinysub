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
const MIN_LIVE_WORDS_TO_APPEND = 2;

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

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

/** Ưu tiên dịch theo cụm câu hoàn chỉnh để tránh bản dịch bị giật/cứng vì mảnh 1 từ chưa dứt. */
export function buildOverlayTranslationSource(committedLine: string, liveLine: string): string {
  const committed = committedLine.trim();
  const live = liveLine.trim();
  if (!committed) return countWords(live) >= MIN_LIVE_WORDS_TO_APPEND ? live : '';
  if (!live) return committed;
  if (countWords(live) < MIN_LIVE_WORDS_TO_APPEND) return committed;
  return `${committed} ${live}`;
}
