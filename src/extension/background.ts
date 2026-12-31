import { detectDefaultLocale, getMessages } from '../domain/i18n';
import {
  DEFAULT_SETTINGS,
  getLanguagePack,
  type AppLocale,
  type CommittedSpeechChunk,
  type RuntimeMessage,
  type SubtitleDisplayPayload,
  type SubtitleSessionStatus,
  type TabSessionSnapshot,
  type TinyAsrInputLanguage,
  type TinyAsrLanguageCode,
  type TinySubSettings,
  type TranslationEngine,
  type TranslationMode,
  type TranslationState,
  type TranslationTargetLanguage,
} from '../domain/tinyasr.types';
import {
  bookmarkSessionLatestCue,
  clearAllTranscripts,
  clearSessionTranscript,
  flushTranscriptHistory,
  restoreClearedTranscript,
  toggleSessionCueBookmark,
  updateSessionCueTranslation,
} from './session-store';
import {
  ensureOffscreenDocument,
  getTabMediaStreamId,
  loadSavedSettings,
  pushTranslationTargetToOffscreen,
  reinjectActiveOverlay,
  requestOffscreenTranslation,
  saveSavedSettings,
  seekTabVideo,
  sendToOverlay,
  sendToSidePanel,
  syncOverlayStyle,
} from './tab-bridge';
import { followVideoChange, openTranscript, recordCommittedChunk } from './transcript-recorder';

const BOOKMARK_COMMAND = 'bookmark-current-cue';

interface StartTabOptions {
  readonly tabId: number;
  readonly lang: TinyAsrInputLanguage;
  readonly title?: string;
  readonly translateTo?: TranslationTargetLanguage;
  readonly translationMode?: TranslationMode;
}

let activeTabId: number | null = null;
let currentStatus: SubtitleSessionStatus = 'idle';
let currentLocale: AppLocale = detectDefaultLocale();
let currentLang: TinyAsrInputLanguage = DEFAULT_SETTINGS.lang;
let detectedLang: TinyAsrLanguageCode | null = null;
let currentTranslateTo: TranslationTargetLanguage = DEFAULT_SETTINGS.translateTo;
let currentTranslationMode: TranslationMode = DEFAULT_SETTINGS.translationMode;
let translationState: TranslationState = 'off';
let translationEngine: TranslationEngine = 'none';
let lastErrorMessage: string | null = null;

function getSnapshot(): TabSessionSnapshot {
  return {
    tabId: activeTabId,
    status: currentStatus,
    lang: currentLang,
    detectedLang,
    translateTo: currentTranslateTo,
    translationMode: currentTranslationMode,
    translationState,
    translationEngine,
    errorMessage: lastErrorMessage,
  };
}

async function persistSettings(settings: TinySubSettings): Promise<void> {
  currentLocale = settings.locale;
  currentTranslateTo = settings.translateTo;
  currentTranslationMode = settings.translationMode;
  await saveSavedSettings(settings);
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
  currentTranslationMode = settings.translationMode;
  translationState = settings.translateTo === 'off' ? 'off' : 'downloading';
  translationEngine = 'none';
  currentStatus = 'loading';
  lastErrorMessage = null;
  await openTranscript(tabId, lang, title);

  await syncOverlayStyle(tabId, settings);
  await sendToOverlay(tabId, { target: 'overlay', type: 'OVERLAY_STATUS', status: 'loading' });
  await chrome.runtime.sendMessage({
    target: 'offscreen',
    type: 'OFFSCREEN_START',
    tabId,
    streamId,
    lang,
    translateTo: settings.translateTo,
    translationMode: settings.translationMode,
  } satisfies RuntimeMessage);
  return getSnapshot();
}

async function startTabSubtitles(options: StartTabOptions): Promise<TabSessionSnapshot> {
  const { tabId, lang, title = '', translateTo, translationMode } = options;
  if (activeTabId !== null && activeTabId !== tabId) {
    await stopTabSubtitles();
  }

  const settings = await loadSavedSettings();
  const nextSettings: TinySubSettings = {
    ...settings,
    lang,
    translateTo: translateTo ?? settings.translateTo,
    translationMode: translationMode ?? settings.translationMode,
  };
  await persistSettings(nextSettings);
  const copy = getMessages(nextSettings.locale).overlay;

  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content-overlay.js'] });
  } catch (error: unknown) {
    console.warn('TinySub cannot inject into tab:', error);
    activeTabId = null;
    currentStatus = 'error';
    lastErrorMessage = copy.unsupportedPageError;
    return getSnapshot();
  }

  try {
    return await beginCapturePipeline(tabId, lang, nextSettings, title);
  } catch (error: unknown) {
    activeTabId = null;
    currentStatus = 'error';
    lastErrorMessage = error instanceof Error ? error.message : copy.captureAudioError;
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
  translationEngine = 'none';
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
    await flushTranscriptHistory();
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
  const prevStatus = currentStatus;
  currentStatus = message.status;
  lastErrorMessage = message.errorMessage ?? null;
  if (message.detectedLang !== undefined) detectedLang = message.detectedLang;
  if (message.translationState !== undefined) translationState = message.translationState;
  if (message.translationEngine !== undefined) translationEngine = message.translationEngine;

  if (message.status === 'error') {
    activeTabId = null;
    await sendToOverlay(message.tabId, { target: 'overlay', type: 'OVERLAY_HIDE' });
    return;
  }
  if (message.status === 'idle') {
    activeTabId = null;
    return;
  }
  // Đổi chế độ dịch vẫn gửi 'listening': không được xoá phụ đề đang hiện.
  const { tabId, status } = message;
  if (status !== prevStatus) {
    await sendToOverlay(tabId, { target: 'overlay', type: 'OVERLAY_STATUS', status });
  }
  if (currentLang === 'auto' && prevDetected === null && detectedLang !== null) {
    const label = getLanguagePack(detectedLang).label;
    await sendToOverlay(message.tabId, {
      target: 'overlay',
      type: 'OVERLAY_TOAST',
      message: getMessages(currentLocale).overlay.detectedLangToast(label),
    });
  }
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
    translatedLine: payload.translatedLine,
  });

  if (!committedChunk) return;
  const cue = await recordCommittedChunk(tabId, detectedLang ?? currentLang, committedChunk);
  if (cue && translationState === 'ready') {
    const translated = await requestOffscreenTranslation(cue.text);
    if (translated) await updateSessionCueTranslation(cue.id, translated);
  }
}

async function handleBookmarkCommand(): Promise<void> {
  const result = await bookmarkSessionLatestCue();
  if (activeTabId === null) return;
  const copy = getMessages(currentLocale).overlay;
  let toastText = copy.noCueToBookmarkToast;
  if (result.changed) toastText = copy.bookmarkedToast;
  else if (result.hasCue) toastText = copy.alreadyBookmarkedToast;
  await sendToOverlay(activeTabId, { target: 'overlay', type: 'OVERLAY_TOAST', message: toastText });
}

async function handleBackgroundMessage(
  message: Extract<RuntimeMessage, { target: 'background' }>,
): Promise<unknown> {
  switch (message.type) {
    case 'GET_STATUS':
      return getSnapshot();
    case 'START_TAB_SUBTITLES':
      return startTabSubtitles({
        tabId: message.tabId,
        lang: message.lang,
        title: message.title,
        translateTo: message.translateTo,
        translationMode: message.translationMode,
      });
    case 'STOP_TAB_SUBTITLES':
      return stopTabSubtitles();
    case 'UPDATE_SETTINGS':
      await persistSettings(message.settings);
      if (activeTabId !== null) {
        await syncOverlayStyle(activeTabId, message.settings);
        await pushTranslationTargetToOffscreen(
          message.settings.translateTo,
          message.settings.translationMode,
        );
      }
      return { ok: true };
    case 'RETRY_TRANSLATION':
      if (activeTabId !== null) {
        await pushTranslationTargetToOffscreen(currentTranslateTo, currentTranslationMode);
      }
      return { ok: true };
    case 'SEEK_TAB_VIDEO':
      return seekTabVideo(message.tabId, message.seconds);
    case 'TOGGLE_CUE_BOOKMARK':
      await toggleSessionCueBookmark(message.cueId);
      return { ok: true };
    case 'CLEAR_TRANSCRIPT':
      return clearSessionTranscript();
    case 'RESTORE_TRANSCRIPT':
      await restoreClearedTranscript();
      return { ok: true };
    case 'CLEAR_ALL_TRANSCRIPTS':
      await clearAllTranscripts();
      return { ok: true };
    case 'OFFSCREEN_STATUS':
      await handleOffscreenStatus(message);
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

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (tabId !== activeTabId) return;
  if (changeInfo.url) void followVideoChange(tabId, detectedLang ?? currentLang, changeInfo.url);
  if (changeInfo.status !== 'complete') return;
  void loadSavedSettings().then(async (settings) => {
    if (activeTabId !== tabId) return;
    const restored = await reinjectActiveOverlay(tabId, settings, currentStatus);
    if (!restored && activeTabId === tabId) {
      await stopTabSubtitles();
    }
  });
});
