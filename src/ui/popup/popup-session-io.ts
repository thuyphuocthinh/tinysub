import { resolveLocale } from '../../domain/i18n';
import {
  DEFAULT_SETTINGS,
  isRunningStatus,
  type PackRequest,
  type RuntimeMessage,
  type SubtitleSessionStatus,
  type TabSessionSnapshot,
  type TinySubSettings,
  type TranslationState,
} from '../../domain/tinyasr.types';
import {
  resolveSubtitleDisplayMode,
  resolveTranslateTo,
  resolveTranslationMode,
} from '../../domain/translation-policy';

const SETTINGS_STORAGE_KEY = 'tinysub_settings';
const FONT_SIZE_PRESETS = [16, 20, 24, 28] as const;

export const INITIAL_SNAPSHOT: TabSessionSnapshot = {
  tabId: null,
  tabTitle: '',
  status: 'idle',
  lang: DEFAULT_SETTINGS.lang,
  detectedLang: null,
  translateTo: DEFAULT_SETTINGS.translateTo,
  translationMode: DEFAULT_SETTINGS.translationMode,
  translationState: 'off',
  translationEngine: 'none',
  errorCode: null,
  download: null,
};

export interface ActiveTabMeta {
  readonly tabId: number | null;
  readonly windowId: number | null;
  readonly title: string;
}

export const EMPTY_TAB_META: ActiveTabMeta = { tabId: null, windowId: null, title: '' };

function snapFontSizeToPreset(fontSizePx: number): number {
  let nearest: number = FONT_SIZE_PRESETS[1];
  let bestDelta = Math.abs(fontSizePx - nearest);
  for (const preset of FONT_SIZE_PRESETS) {
    const delta = Math.abs(fontSizePx - preset);
    if (delta < bestDelta) {
      bestDelta = delta;
      nearest = preset;
    }
  }
  return nearest;
}

export async function sendBackground<T>(
  message: Extract<RuntimeMessage, { target: 'background' }>,
): Promise<T> {
  return chrome.runtime.sendMessage(message) as Promise<T>;
}

/** Phần chạy nền tải gói thay, để đóng Popup không làm hỏng việc tải. Gọi trong user click. */
export async function requestTranslationPack(request: PackRequest): Promise<TranslationState> {
  try {
    await sendBackground({ target: 'background', type: 'OPEN_OFFSCREEN' });
    const message: RuntimeMessage = { target: 'offscreen', type: 'OFFSCREEN_PREPARE_PACK', ...request };
    const response = (await chrome.runtime.sendMessage(message)) as { state?: TranslationState } | undefined;
    return response?.state ?? 'unavailable';
  } catch (error: unknown) {
    console.warn('[TinySub popup] Translation pack request failed:', error);
    return 'unavailable';
  }
}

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
    fontSizePx: snapFontSizeToPreset(saved?.fontSizePx ?? DEFAULT_SETTINGS.fontSizePx),
    backdrop: saved?.backdrop ?? DEFAULT_SETTINGS.backdrop,
  };
}

/** Chưa lưu cài đặt lần nào: các lựa chọn đang hiện đều là mặc định. */
export async function isFirstUse(): Promise<boolean> {
  const stored = await chrome.storage.local.get(SETTINGS_STORAGE_KEY);
  return stored[SETTINGS_STORAGE_KEY] === undefined;
}

export function isRunningOnTab(snapshot: TabSessionSnapshot, activeTabId: number | null): boolean {
  if (activeTabId === null || snapshot.tabId !== activeTabId) return false;
  return isRunningStatus(snapshot.status);
}

export function resolveDisplayStatus(
  snapshot: TabSessionSnapshot,
  runningHere: boolean,
): SubtitleSessionStatus {
  if (snapshot.status === 'error') return 'error';
  if (runningHere) return snapshot.status;
  return 'idle';
}

export async function requestToggle(
  tab: ActiveTabMeta,
  runningHere: boolean,
  settings: TinySubSettings,
): Promise<TabSessionSnapshot> {
  if (runningHere || tab.tabId === null) {
    return sendBackground<TabSessionSnapshot>({ target: 'background', type: 'STOP_TAB_SUBTITLES' });
  }
  return sendBackground<TabSessionSnapshot>({
    target: 'background',
    type: 'START_TAB_SUBTITLES',
    tabId: tab.tabId,
    lang: settings.lang,
    translateTo: settings.translateTo,
    translationMode: settings.translationMode,
    title: tab.title,
  });
}

/** Lưu cài đặt; ngôn ngữ chỉ đổi ngay khi phiên đang chạy ở chính tab này. */
export async function pushSettings(
  settings: TinySubSettings,
  sessionLang: TinySubSettings['lang'] | null,
): Promise<void> {
  await sendBackground({ target: 'background', type: 'UPDATE_SETTINGS', settings });
  if (sessionLang === null) return;
  await sendBackground({ target: 'background', type: 'SET_SESSION_LANGUAGE', lang: sessionLang });
}

/** Đưa người dùng tới tab đang chạy phụ đề, kể cả khi tab đó ở cửa sổ khác. */
export async function focusTab(tabId: number): Promise<void> {
  const tab = await chrome.tabs.update(tabId, { active: true });
  if (tab) await chrome.windows.update(tab.windowId, { focused: true });
}
