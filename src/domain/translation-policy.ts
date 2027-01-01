import {
  DEFAULT_SETTINGS,
  LANGUAGE_PACKS,
  type AppLocale,
  type SubtitleDisplayMode,
  type TinyAsrLanguageCode,
  type TinySubSettings,
  type TranslationMode,
  type TranslationTargetLanguage,
} from './tinyasr.types';

export interface TranslationPair {
  readonly sourceLanguage: string;
  readonly targetLanguage: string;
}

export interface OverlayVisibility {
  readonly hideBox: boolean;
  readonly showOriginal: boolean;
  readonly showTranslated: boolean;
  /** Đang hiện đủ cả dòng gốc lẫn dòng dịch. */
  readonly bilingual: boolean;
}

const SUPPORTED_CODES = new Set<string>(LANGUAGE_PACKS.map((pack) => pack.code));

const TRANSLATOR_CODE_OVERRIDES: Readonly<Partial<Record<TinyAsrLanguageCode, string>>> = {
  'zh-Hans': 'zh',
};

/** Chưa biết video nói tiếng gì thì tải sẵn gói này: gặp nhiều nhất, và tiếng khác cũng dịch qua nó. */
export const COMMON_SOURCE_LANG: TinyAsrLanguageCode = 'en';

export function toTranslatorBcp47(code: TinyAsrLanguageCode): string {
  return TRANSLATOR_CODE_OVERRIDES[code] ?? code;
}

/** TinyLID sử dụng mã chuẩn ISO ngắn (ví dụ `zh` thay vì `zh-Hans`). */
export const LID_CANDIDATES_CSV = LANGUAGE_PACKS.map((pack) => toTranslatorBcp47(pack.code)).join(',');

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

/** Người mới được dịch sẵn sang ngôn ngữ giao diện; đã từng lưu cài đặt thì giữ đúng lựa chọn cũ. */
export function resolveTranslateTo(
  saved: Partial<TinySubSettings> | undefined,
  locale: AppLocale,
): TranslationTargetLanguage {
  return saved ? (saved.translateTo ?? DEFAULT_SETTINGS.translateTo) : locale;
}

export function resolveTranslationMode(value: unknown): TranslationMode {
  return value === 'ai' ? 'ai' : DEFAULT_SETTINGS.translationMode;
}

export function resolveSubtitleDisplayMode(value: unknown): SubtitleDisplayMode {
  if (value === 'both' || value === 'original' || value === 'translated' || value === 'hidden') {
    return value;
  }
  return 'both';
}

export function resolveEffectiveDisplayMode(
  displayMode: SubtitleDisplayMode,
  translateTo: TranslationTargetLanguage,
): SubtitleDisplayMode {
  if (displayMode === 'hidden') return 'hidden';
  if (translateTo === 'off') return 'original';
  return displayMode;
}

export function resolveOverlayVisibility(
  displayMode: SubtitleDisplayMode,
  hasOriginal: boolean,
  hasTranslated: boolean,
): OverlayVisibility {
  if (displayMode === 'hidden') {
    return { hideBox: true, showOriginal: false, showTranslated: false, bilingual: false };
  }
  if (displayMode === 'original') {
    return {
      hideBox: !hasOriginal,
      showOriginal: hasOriginal,
      showTranslated: false,
      bilingual: false,
    };
  }
  if (displayMode === 'translated') {
    return {
      hideBox: !hasTranslated,
      showOriginal: false,
      showTranslated: hasTranslated,
      bilingual: false,
    };
  }
  return {
    hideBox: !hasOriginal && !hasTranslated,
    showOriginal: hasOriginal,
    showTranslated: hasTranslated,
    bilingual: hasOriginal && hasTranslated,
  };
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

/** Chỉ dịch phần câu đã chốt để tránh dính lỗi đồng âm trên chữ xám đang đoán dở. */
export function buildOverlayTranslationSource(committedLine: string): string {
  return committedLine.trim();
}
