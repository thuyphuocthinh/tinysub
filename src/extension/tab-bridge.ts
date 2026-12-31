import { resolveLocale } from '../domain/i18n';
import {
  DEFAULT_SETTINGS,
  type RuntimeMessage,
  type SubtitleSessionStatus,
  type TinySubSettings,
  type TranslationMode,
  type TranslationTargetLanguage,
  type VideoTimeSnapshot,
} from '../domain/tinyasr.types';
import {
  resolveEffectiveDisplayMode,
  resolveSubtitleDisplayMode,
  resolveTranslationMode,
} from '../domain/translation-policy';

const OFFSCREEN_PATH = 'offscreen.html';
const SETTINGS_STORAGE_KEY = 'tinysub_settings';
const FALLBACK_VIDEO_TIME: VideoTimeSnapshot = { currentTime: 0, seekable: false };

export async function loadSavedSettings(): Promise<TinySubSettings> {
  const stored = await chrome.storage.local.get(SETTINGS_STORAGE_KEY);
  const candidate = stored[SETTINGS_STORAGE_KEY] as Partial<TinySubSettings> | undefined;
  return {
    locale: resolveLocale(candidate?.locale),
    lang: candidate?.lang ?? DEFAULT_SETTINGS.lang,
    translateTo: candidate?.translateTo ?? DEFAULT_SETTINGS.translateTo,
    translationMode: resolveTranslationMode(candidate?.translationMode),
    displayMode: resolveSubtitleDisplayMode(candidate?.displayMode),
    fontSizePx: candidate?.fontSizePx ?? DEFAULT_SETTINGS.fontSizePx,
    backdrop: candidate?.backdrop ?? DEFAULT_SETTINGS.backdrop,
  };
}

export async function saveSavedSettings(settings: TinySubSettings): Promise<void> {
  await chrome.storage.local.set({ [SETTINGS_STORAGE_KEY]: settings });
}

export async function ensureOffscreenDocument(): Promise<void> {
  const contexts = await chrome.runtime.getContexts({
    contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
    documentUrls: [chrome.runtime.getURL(OFFSCREEN_PATH)],
  });
  if (contexts.length > 0) return;

  await chrome.offscreen.createDocument({
    url: OFFSCREEN_PATH,
    reasons: [chrome.offscreen.Reason.USER_MEDIA, chrome.offscreen.Reason.AUDIO_PLAYBACK],
    justification: 'Capture active tab audio and run local TinyASR WebAssembly transcription.',
  });
}

export function getTabMediaStreamId(targetTabId: number): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    chrome.tabCapture.getMediaStreamId({ targetTabId }, (streamId) => {
      const runtimeError = chrome.runtime.lastError;
      if (runtimeError || !streamId) {
        reject(new Error(runtimeError?.message ?? 'Không thể bắt âm thanh của tab này.'));
        return;
      }
      resolve(streamId);
    });
  });
}

export async function syncOverlayStyle(tabId: number, settings: TinySubSettings): Promise<void> {
  await sendToOverlay(tabId, {
    target: 'overlay',
    type: 'OVERLAY_STYLE',
    fontSizePx: settings.fontSizePx,
    backdrop: settings.backdrop,
    displayMode: resolveEffectiveDisplayMode(settings.displayMode, settings.translateTo),
    locale: settings.locale,
  });
}

export async function sendToOverlay(
  tabId: number,
  message: Extract<RuntimeMessage, { target: 'overlay' }>,
): Promise<void> {
  try {
    await chrome.tabs.sendMessage(tabId, message);
  } catch (error: unknown) {
    console.warn('TinySub overlay unreachable:', error);
  }
}

export async function queryTabVideoTime(tabId: number): Promise<VideoTimeSnapshot> {
  try {
    const response = (await chrome.tabs.sendMessage(tabId, {
      target: 'overlay',
      type: 'OVERLAY_GET_VIDEO_TIME',
    } satisfies RuntimeMessage)) as Partial<VideoTimeSnapshot> | undefined;
    if (typeof response?.currentTime === 'number' && typeof response.seekable === 'boolean') {
      return { currentTime: response.currentTime, seekable: response.seekable };
    }
    return FALLBACK_VIDEO_TIME;
  } catch (error: unknown) {
    console.warn('TinySub video time fallback:', error);
    return FALLBACK_VIDEO_TIME;
  }
}

export async function seekTabVideo(tabId: number, seconds: number): Promise<{ readonly ok: boolean }> {
  try {
    const response = (await chrome.tabs.sendMessage(tabId, {
      target: 'overlay',
      type: 'OVERLAY_SEEK',
      seconds,
    } satisfies RuntimeMessage)) as { ok?: boolean } | undefined;
    return { ok: response?.ok === true };
  } catch (error: unknown) {
    console.warn('TinySub seek failed:', error);
    return { ok: false };
  }
}

export async function sendToSidePanel(
  message: Extract<RuntimeMessage, { target: 'sidepanel' }>,
): Promise<void> {
  try {
    await chrome.runtime.sendMessage(message);
  } catch (error: unknown) {
    const text = error instanceof Error ? error.message : String(error);
    if (!text.includes('Receiving end does not exist')) {
      console.warn('TinySub sidepanel broadcast warning:', error);
    }
  }
}

export async function pushTranslationTargetToOffscreen(
  translateTo: TranslationTargetLanguage,
  translationMode: TranslationMode,
): Promise<void> {
  try {
    await chrome.runtime.sendMessage({
      target: 'offscreen',
      type: 'OFFSCREEN_SET_TRANSLATION',
      translateTo,
      translationMode,
    } satisfies RuntimeMessage);
  } catch (error: unknown) {
    console.warn('TinySub offscreen translation update skipped:', error);
  }
}

export async function reinjectActiveOverlay(
  tabId: number,
  settings: TinySubSettings,
  status: SubtitleSessionStatus,
): Promise<boolean> {
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content-overlay.js'] });
    await syncOverlayStyle(tabId, settings);
    if (status === 'loading' || status === 'listening') {
      await sendToOverlay(tabId, { target: 'overlay', type: 'OVERLAY_STATUS', status });
    }
    return true;
  } catch (error: unknown) {
    console.warn('TinySub overlay reinject failed:', error);
    return false;
  }
}

export async function requestOffscreenTranslation(text: string): Promise<string> {
  try {
    const response = (await chrome.runtime.sendMessage({
      target: 'offscreen',
      type: 'OFFSCREEN_TRANSLATE_TEXT',
      text,
    } satisfies RuntimeMessage)) as { translated?: string } | undefined;
    return response?.translated?.trim() ?? '';
  } catch (error: unknown) {
    console.warn('TinySub full-sentence translation skipped:', error);
    return '';
  }
}
