import {
  DEFAULT_SETTINGS,
  getLanguagePack,
  type CommittedSpeechChunk,
  type RuntimeMessage,
  type SubtitleDisplayPayload,
  type SubtitleSessionStatus,
  type TabSessionSnapshot,
  type TinyAsrInputLanguage,
  type TinyAsrLanguageCode,
  type TinySubSettings,
  type TranslationState,
  type TranslationTargetLanguage,
} from '../domain/tinyasr.types';
import {
  appendSessionCue,
  bookmarkSessionLatestCue,
  clearSessionTranscript,
  resetSessionTranscript,
  toggleSessionCueBookmark,
} from './session-store';
import {
  ensureOffscreenDocument,
  getTabMediaStreamId,
  queryTabVideoTime,
  seekTabVideo,
  sendToOverlay,
  sendToSidePanel,
} from './tab-bridge';

const SETTINGS_STORAGE_KEY = 'tinysub_settings';
const BOOKMARK_COMMAND = 'bookmark-current-cue';

let activeTabId: number | null = null;
let currentStatus: SubtitleSessionStatus = 'idle';
let currentLang: TinyAsrInputLanguage = DEFAULT_SETTINGS.lang;
let detectedLang: TinyAsrLanguageCode | null = null;
let currentTranslateTo: TranslationTargetLanguage = DEFAULT_SETTINGS.translateTo;
let translationState: TranslationState = 'off';
let lastErrorMessage: string | null = null;
let sessionStartedAt = 0;

function getSnapshot(): TabSessionSnapshot {
  return {
    tabId: activeTabId,
    status: currentStatus,
    lang: currentLang,
    detectedLang,
    translateTo: currentTranslateTo,
    translationState,
    errorMessage: lastErrorMessage,
  };
}

async function loadSettings(): Promise<TinySubSettings> {
  const stored = await chrome.storage.local.get(SETTINGS_STORAGE_KEY);
  const candidate = stored[SETTINGS_STORAGE_KEY] as Partial<TinySubSettings> | undefined;
  return {
    lang: candidate?.lang ?? DEFAULT_SETTINGS.lang,
    translateTo: candidate?.translateTo ?? DEFAULT_SETTINGS.translateTo,
    fontSizePx: candidate?.fontSizePx ?? DEFAULT_SETTINGS.fontSizePx,
    backdrop: candidate?.backdrop ?? DEFAULT_SETTINGS.backdrop,
  };
}

async function saveSettings(settings: TinySubSettings): Promise<void> {
  await chrome.storage.local.set({ [SETTINGS_STORAGE_KEY]: settings });
}

async function pushTranslationTargetToOffscreen(
  translateTo: TranslationTargetLanguage,
): Promise<void> {
  if (activeTabId === null) return;
  try {
    await chrome.runtime.sendMessage({
      target: 'offscreen',
      type: 'OFFSCREEN_SET_TRANSLATION',
      translateTo,
    } satisfies RuntimeMessage);
  } catch (error: unknown) {
    console.warn('TinySub offscreen translation update skipped:', error);
  }
}

async function beginCapturePipeline(
  tabId: number,
  lang: TinyAsrInputLanguage,
  settings: TinySubSettings,
  title: string,
): Promise<TabSessionSnapshot> {
  await ensureOffscreenDocument();
  const streamId = await getTabMediaStreamId(tabId);
  activeTabId = tabId;
  currentLang = lang;
  detectedLang = lang === 'auto' ? null : lang;
  currentTranslateTo = settings.translateTo;
  translationState = settings.translateTo === 'off' ? 'off' : 'downloading';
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
    translateTo: settings.translateTo,
  } satisfies RuntimeMessage);
  return getSnapshot();
}

async function startTabSubtitles(
  tabId: number,
  lang: TinyAsrInputLanguage,
  title = '',
  translateTo?: TranslationTargetLanguage,
): Promise<TabSessionSnapshot> {
  if (activeTabId !== null && activeTabId !== tabId) {
    await stopTabSubtitles();
  }

  const settings = await loadSettings();
  const nextSettings: TinySubSettings = {
    ...settings,
    lang,
    translateTo: translateTo ?? settings.translateTo,
  };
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
  detectedLang = null;
  translationState = 'off';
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
    void sendToSidePanel({
      target: 'sidepanel',
      type: 'SIDEPANEL_LIVE_PREVIEW',
      tabId: prevTabId,
      liveLine: '',
      translatedLine: '',
    });
  }
  return getSnapshot();
}

async function handleOffscreenStatus(
  message: Extract<RuntimeMessage, { type: 'OFFSCREEN_STATUS' }>,
): Promise<void> {
  if (activeTabId !== message.tabId && message.status !== 'idle') return;
  const prevDetected = detectedLang;
  currentStatus = message.status;
  lastErrorMessage = message.errorMessage ?? null;
  if (message.detectedLang !== undefined) detectedLang = message.detectedLang;
  if (message.translationState !== undefined) translationState = message.translationState;

  if (message.status === 'error') {
    activeTabId = null;
    await sendToOverlay(message.tabId, { target: 'overlay', type: 'OVERLAY_HIDE' });
    return;
  }
  if (message.status === 'idle') {
    activeTabId = null;
    return;
  }
  await sendToOverlay(message.tabId, {
    target: 'overlay',
    type: 'OVERLAY_STATUS',
    status: message.status,
  });
  if (currentLang === 'auto' && prevDetected === null && detectedLang !== null) {
    const label = getLanguagePack(detectedLang).label;
    await sendToOverlay(message.tabId, {
      target: 'overlay',
      type: 'OVERLAY_TOAST',
      message: `Đã nhận diện: ${label}`,
    });
  }
}

async function handleOffscreenSubtitle(
  tabId: number,
  payload: SubtitleDisplayPayload,
  committedChunk?: CommittedSpeechChunk | null,
  translatedCueText?: string,
): Promise<void> {
  if (activeTabId !== tabId) return;
  await sendToOverlay(tabId, { target: 'overlay', type: 'OVERLAY_UPDATE', payload });
  void sendToSidePanel({
    target: 'sidepanel',
    type: 'SIDEPANEL_LIVE_PREVIEW',
    tabId,
    liveLine: payload.liveLine,
    translatedLine: payload.translatedLine,
  });

  if (!committedChunk) return;
  const videoTime = await queryTabVideoTime(tabId);
  const elapsedSec = sessionStartedAt > 0 ? Math.max(0, (Date.now() - sessionStartedAt) / 1_000) : 0;
  await appendSessionCue({
    tabId,
    lang: detectedLang ?? currentLang,
    chunk: committedChunk,
    translatedText: translatedCueText,
    videoTime,
    elapsedSec,
    now: Date.now(),
  });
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
      return startTabSubtitles(message.tabId, message.lang, message.title, message.translateTo);
    case 'STOP_TAB_SUBTITLES':
      return stopTabSubtitles();
    case 'UPDATE_SETTINGS':
      await saveSettings(message.settings);
      currentTranslateTo = message.settings.translateTo;
      if (activeTabId !== null) {
        await sendToOverlay(activeTabId, {
          target: 'overlay',
          type: 'OVERLAY_STYLE',
          fontSizePx: message.settings.fontSizePx,
          backdrop: message.settings.backdrop,
        });
        await pushTranslationTargetToOffscreen(message.settings.translateTo);
      }
      return { ok: true };
    case 'RETRY_TRANSLATION':
      await pushTranslationTargetToOffscreen(currentTranslateTo);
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
      await handleOffscreenStatus(message);
      return { ok: true };
    case 'OFFSCREEN_SUBTITLE':
      await handleOffscreenSubtitle(
        message.tabId,
        message.payload,
        message.committedChunk,
        message.translatedCueText,
      );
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
