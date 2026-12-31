import {
  DEFAULT_SETTINGS,
  type CommittedSpeechChunk,
  type RuntimeMessage,
  type SubtitleDisplayPayload,
  type SubtitleSessionStatus,
  type TabSessionSnapshot,
  type TinyAsrLanguageCode,
  type TinySubSettings,
  type VideoTimeSnapshot,
} from '../domain/tinyasr.types';
import {
  appendSessionCue,
  bookmarkSessionLatestCue,
  clearSessionTranscript,
  resetSessionTranscript,
  toggleSessionCueBookmark,
} from './session-store';

const SETTINGS_STORAGE_KEY = 'tinysub_settings';
const OFFSCREEN_PATH = 'offscreen.html';
const BOOKMARK_COMMAND = 'bookmark-current-cue';
const FALLBACK_VIDEO_TIME: VideoTimeSnapshot = { currentTime: 0, seekable: false };

let activeTabId: number | null = null;
let currentStatus: SubtitleSessionStatus = 'idle';
let currentLang: TinyAsrLanguageCode = DEFAULT_SETTINGS.lang;
let lastErrorMessage: string | null = null;
let sessionStartedAt = 0;

function getSnapshot(): TabSessionSnapshot {
  return {
    tabId: activeTabId,
    status: currentStatus,
    lang: currentLang,
    errorMessage: lastErrorMessage,
  };
}

async function loadSettings(): Promise<TinySubSettings> {
  const stored = await chrome.storage.local.get(SETTINGS_STORAGE_KEY);
  const candidate = stored[SETTINGS_STORAGE_KEY] as Partial<TinySubSettings> | undefined;
  return {
    lang: candidate?.lang ?? DEFAULT_SETTINGS.lang,
    fontSizePx: candidate?.fontSizePx ?? DEFAULT_SETTINGS.fontSizePx,
    backdrop: candidate?.backdrop ?? DEFAULT_SETTINGS.backdrop,
  };
}

async function saveSettings(settings: TinySubSettings): Promise<void> {
  await chrome.storage.local.set({ [SETTINGS_STORAGE_KEY]: settings });
}

async function ensureOffscreenDocument(): Promise<void> {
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

function getTabMediaStreamId(targetTabId: number): Promise<string> {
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

async function sendToOverlay(
  tabId: number,
  message: Extract<RuntimeMessage, { target: 'overlay' }>,
): Promise<void> {
  try {
    await chrome.tabs.sendMessage(tabId, message);
  } catch (error: unknown) {
    console.warn('TinySub overlay unreachable:', error);
  }
}

async function queryTabVideoTime(tabId: number): Promise<VideoTimeSnapshot> {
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

async function sendToSidePanel(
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

async function beginCapturePipeline(
  tabId: number,
  lang: TinyAsrLanguageCode,
  settings: TinySubSettings,
  title: string,
): Promise<TabSessionSnapshot> {
  await ensureOffscreenDocument();
  const streamId = await getTabMediaStreamId(tabId);
  activeTabId = tabId;
  currentLang = lang;
  currentStatus = 'loading';
  lastErrorMessage = null;
  sessionStartedAt = Date.now();
  await resetSessionTranscript(tabId, lang, title);

  await sendToOverlay(tabId, {
    target: 'overlay',
    type: 'OVERLAY_STYLE',
    fontSizePx: settings.fontSizePx,
    backdrop: settings.backdrop,
  });
  await sendToOverlay(tabId, { target: 'overlay', type: 'OVERLAY_STATUS', status: 'loading' });
  await chrome.runtime.sendMessage({
    target: 'offscreen',
    type: 'OFFSCREEN_START',
    tabId,
    streamId,
    lang,
  } satisfies RuntimeMessage);
  return getSnapshot();
}

async function startTabSubtitles(
  tabId: number,
  lang: TinyAsrLanguageCode,
  title = '',
): Promise<TabSessionSnapshot> {
  if (activeTabId !== null && activeTabId !== tabId) {
    await stopTabSubtitles();
  }

  const settings = await loadSettings();
  const nextSettings: TinySubSettings = { ...settings, lang };
  await saveSettings(nextSettings);

  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content-overlay.js'] });
  } catch (error: unknown) {
    console.warn('TinySub cannot inject into tab:', error);
    activeTabId = null;
    currentStatus = 'error';
    lastErrorMessage = 'Trang này không hỗ trợ phụ đề trực tiếp.';
    return getSnapshot();
  }

  try {
    return await beginCapturePipeline(tabId, lang, nextSettings, title);
  } catch (error: unknown) {
    activeTabId = null;
    currentStatus = 'error';
    lastErrorMessage =
      error instanceof Error ? error.message : 'Không thể bắt âm thanh của tab này.';
    await sendToOverlay(tabId, { target: 'overlay', type: 'OVERLAY_HIDE' });
    return getSnapshot();
  }
}

async function stopTabSubtitles(): Promise<TabSessionSnapshot> {
  const prevTabId = activeTabId;
  activeTabId = null;
  currentStatus = 'idle';
  lastErrorMessage = null;

  try {
    await chrome.runtime.sendMessage({
      target: 'offscreen',
      type: 'OFFSCREEN_STOP',
    } satisfies RuntimeMessage);
  } catch (error: unknown) {
    console.warn('TinySub offscreen stop skipped:', error);
  }

  if (prevTabId !== null) {
    await sendToOverlay(prevTabId, { target: 'overlay', type: 'OVERLAY_HIDE' });
    void sendToSidePanel({ target: 'sidepanel', type: 'SIDEPANEL_LIVE_PREVIEW', tabId: prevTabId, liveLine: '' });
  }
  return getSnapshot();
}

async function handleOffscreenStatus(
  tabId: number,
  status: SubtitleSessionStatus,
  errorMessage?: string | null,
): Promise<void> {
  if (activeTabId !== tabId && status !== 'idle') return;
  currentStatus = status;
  lastErrorMessage = errorMessage ?? null;
  if (status === 'error') {
    activeTabId = null;
    await sendToOverlay(tabId, { target: 'overlay', type: 'OVERLAY_HIDE' });
    return;
  }
  if (status === 'idle') {
    activeTabId = null;
    return;
  }
  await sendToOverlay(tabId, { target: 'overlay', type: 'OVERLAY_STATUS', status });
}

async function handleOffscreenSubtitle(
  tabId: number,
  payload: SubtitleDisplayPayload,
  committedChunk?: CommittedSpeechChunk | null,
): Promise<void> {
  if (activeTabId !== tabId) return;
  await sendToOverlay(tabId, { target: 'overlay', type: 'OVERLAY_UPDATE', payload });
  void sendToSidePanel({
    target: 'sidepanel',
    type: 'SIDEPANEL_LIVE_PREVIEW',
    tabId,
    liveLine: payload.liveLine,
  });

  if (!committedChunk) return;
  const videoTime = await queryTabVideoTime(tabId);
  const elapsedSec = sessionStartedAt > 0 ? Math.max(0, (Date.now() - sessionStartedAt) / 1_000) : 0;
  await appendSessionCue({
    tabId,
    lang: currentLang,
    chunk: committedChunk,
    videoTime,
    elapsedSec,
    now: Date.now(),
  });
}

async function seekTabVideo(tabId: number, seconds: number): Promise<{ readonly ok: boolean }> {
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

async function handleBookmarkCommand(): Promise<void> {
  const result = await bookmarkSessionLatestCue();
  if (activeTabId === null) return;
  let toastText = 'Chưa có câu phụ đề để ghim';
  if (result.changed) toastText = 'Đã ghim câu phụ đề';
  else if (result.hasCue) toastText = 'Câu mới nhất đã được ghim';
  await sendToOverlay(activeTabId, { target: 'overlay', type: 'OVERLAY_TOAST', message: toastText });
}

async function handleBackgroundMessage(
  message: Extract<RuntimeMessage, { target: 'background' }>,
): Promise<unknown> {
  switch (message.type) {
    case 'GET_STATUS':
      return getSnapshot();
    case 'START_TAB_SUBTITLES':
      return startTabSubtitles(message.tabId, message.lang, message.title);
    case 'STOP_TAB_SUBTITLES':
      return stopTabSubtitles();
    case 'UPDATE_SETTINGS':
      await saveSettings(message.settings);
      if (activeTabId !== null) {
        await sendToOverlay(activeTabId, {
          target: 'overlay',
          type: 'OVERLAY_STYLE',
          fontSizePx: message.settings.fontSizePx,
          backdrop: message.settings.backdrop,
        });
      }
      return { ok: true };
    case 'SEEK_TAB_VIDEO':
      return seekTabVideo(message.tabId, message.seconds);
    case 'TOGGLE_CUE_BOOKMARK':
      await toggleSessionCueBookmark(message.cueId);
      return { ok: true };
    case 'CLEAR_TRANSCRIPT':
      await clearSessionTranscript();
      return { ok: true };
    case 'OFFSCREEN_STATUS':
      await handleOffscreenStatus(message.tabId, message.status, message.errorMessage);
      return { ok: true };
    case 'OFFSCREEN_SUBTITLE':
      await handleOffscreenSubtitle(message.tabId, message.payload, message.committedChunk);
      return { ok: true };
  }
}

chrome.runtime.onMessage.addListener((message: RuntimeMessage, _sender, sendResponse) => {
  if (!message || message.target !== 'background') return false;
  void (async () => {
    try {
      const result = await handleBackgroundMessage(message);
      sendResponse(result);
    } catch (error: unknown) {
      sendResponse({ error: error instanceof Error ? error.message : String(error) });
    }
  })();
  return true;
});

chrome.commands.onCommand.addListener((command) => {
  if (command === BOOKMARK_COMMAND) {
    void handleBookmarkCommand();
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  if (tabId === activeTabId) {
    void stopTabSubtitles();
  }
});
