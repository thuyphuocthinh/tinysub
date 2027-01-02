import { resolveLocale } from '../../domain/i18n';
import { DEFAULT_SETTINGS, type TinySubSettings } from '../../domain/tinyasr.types';
import {
  resolveSubtitleDisplayMode,
  resolveTranslateTo,
  resolveTranslationMode,
} from '../../domain/translation-policy';

export const SETTINGS_STORAGE_KEY = 'tinysub_settings';

export async function readSavedSettings(): Promise<TinySubSettings> {
  const stored = await chrome.storage.local.get(SETTINGS_STORAGE_KEY);
  const saved = stored[SETTINGS_STORAGE_KEY] as Partial<TinySubSettings> | undefined;
  const locale = resolveLocale(saved?.locale);
  return {
    locale,
    lang: saved?.lang ?? DEFAULT_SETTINGS.lang,
    translateTo: resolveTranslateTo(saved, locale),
    translationMode: resolveTranslationMode(saved?.translationMode),
    displayMode: resolveSubtitleDisplayMode(saved?.displayMode),
    fontSizePx: saved?.fontSizePx ?? DEFAULT_SETTINGS.fontSizePx,
    backdrop: saved?.backdrop ?? DEFAULT_SETTINGS.backdrop,
  };
}
