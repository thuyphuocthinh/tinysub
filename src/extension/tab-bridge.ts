import { getMessages, resolveLocale } from '../domain/i18n';
import { SessionError } from '../domain/session-error';
import { formatDisplayTimestamp } from '../domain/subtitle-exporter';
import {
  DEFAULT_SETTINGS,
  isRunningStatus,
  type RuntimeMessage,
  type SubtitleSessionStatus,
  type TinySubSettings,
} from '../domain/tinyasr.types';
import {
  resolveEffectiveDisplayMode,
  resolveSubtitleDisplayMode,
  resolveTranslateTo,
  resolveTranslationMode,
} from '../domain/translation-policy';
import type { VideoTimes } from '../domain/video-timeline';
import { injectPlayerBridge, queryFrameVideoTimes, seekFrameVideo } from './player-frames';

const OFFSCREEN_PATH = 'offscreen.html';
const SETTINGS_STORAGE_KEY = 'tinysub_settings';

export async function loadSavedSettings(): Promise<TinySubSettings> {
  const stored = await chrome.storage.local.get(SETTINGS_STORAGE_KEY);
  const candidate = stored[SETTINGS_STORAGE_KEY] as Partial<TinySubSettings> | undefined;
  const locale = resolveLocale(candidate?.locale);
  return {
    locale,
    lang: candidate?.lang ?? DEFAULT_SETTINGS.lang,
    translateTo: resolveTranslateTo(candidate, locale),
    translationMode: resolveTranslationMode(candidate?.translationMode),
    displayMode: resolveSubtitleDisplayMode(candidate?.displayMode),
    fontSizePx: candidate?.fontSizePx ?? DEFAULT_SETTINGS.fontSizePx,
    backdrop: candidate?.backdrop ?? DEFAULT_SETTINGS.backdrop,
  };
}

export async function saveSavedSettings(settings: TinySubSettings): Promise<void> {
  await chrome.storage.local.set({ [SETTINGS_STORAGE_KEY]: settings });
}

let openingOffscreen: Promise<void> | null = null;

/** Bật phụ đề và tải gói dịch cùng lúc đều cần trang này, mà Chrome chỉ cho tạo một trang. */
export function ensureOffscreenDocument(): Promise<void> {
  openingOffscreen ??= openOffscreenDocument().finally(() => {
    openingOffscreen = null;
  });
  return openingOffscreen;
}

async function openOffscreenDocument(): Promise<void> {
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
        reject(new SessionError('capture_failed', runtimeError?.message));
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

/** Hỏi trang xem video ở giây nào vào từng mốc giờ thật; trang không có thì tìm trong khung nhúng. */
export async function queryTabVideoTimes(
  tabId: number,
  moments: readonly number[],
): Promise<VideoTimes> {
  try {
    const response = (await chrome.tabs.sendMessage(tabId, {
      target: 'overlay',
      type: 'OVERLAY_GET_VIDEO_TIMES',
      moments,
    } satisfies RuntimeMessage)) as Partial<VideoTimes> | undefined;
    if (response?.seekable && response.seconds?.length === moments.length) {
      return { seconds: response.seconds, seekable: true };
    }
  } catch (error: unknown) {
    console.warn('TinySub video time fallback:', error);
  }
  return queryFrameVideoTimes(tabId, moments);
}

async function seekEmbeddedVideo(tabId: number, seconds: number): Promise<boolean> {
  if (!(await seekFrameVideo(tabId, seconds))) return false;
  const { overlay } = getMessages((await loadSavedSettings()).locale);
  const message = overlay.jumpedTo(formatDisplayTimestamp(seconds));
  await sendToOverlay(tabId, { target: 'overlay', type: 'OVERLAY_TOAST', message });
  return true;
}

export async function seekTabVideo(tabId: number, seconds: number): Promise<{ readonly ok: boolean }> {
  try {
    const response = (await chrome.tabs.sendMessage(tabId, {
      target: 'overlay',
      type: 'OVERLAY_SEEK',
      seconds,
    } satisfies RuntimeMessage)) as { ok?: boolean } | undefined;
    return { ok: response?.ok === true || (await seekEmbeddedVideo(tabId, seconds)) };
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

export async function sendToOffscreen(
  message: Extract<RuntimeMessage, { target: 'offscreen' }>,
): Promise<void> {
  try {
    await chrome.runtime.sendMessage(message);
  } catch (error: unknown) {
    console.warn('TinySub offscreen message skipped:', error);
  }
}

export async function injectOverlay(tabId: number): Promise<boolean> {
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content-overlay.js'] });
    await injectPlayerBridge(tabId);
    return true;
  } catch (error: unknown) {
    console.warn('TinySub cannot inject into tab:', error);
    return false;
  }
}

export async function reinjectActiveOverlay(
  tabId: number,
  settings: TinySubSettings,
  status: SubtitleSessionStatus,
): Promise<boolean> {
  if (!(await injectOverlay(tabId))) return false;
  await syncOverlayStyle(tabId, settings);
  if (isRunningStatus(status)) {
    await sendToOverlay(tabId, { target: 'overlay', type: 'OVERLAY_STATUS', status });
  }
  return true;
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
