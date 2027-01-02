import { detectDefaultLocale, getMessages } from '../domain/i18n';
import { toSessionErrorCode, type SessionErrorCode } from '../domain/session-error';
import {
  DEFAULT_SETTINGS,
  getLanguagePack,
  isRunningStatus,
  type AppLocale,
  type DownloadProgress,
  type RuntimeMessage,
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
import { COMMON_SOURCE_LANG } from '../domain/translation-policy';
import { isPractising } from './practice-session';
import { flushTranscriptHistory, updateSessionCueTranslation } from './session-store';
import {
  noteScreenLine,
  resetScreenLine,
  savePendingPins,
  settlePendingPins,
} from './screen-line-pin';
import {
  ensureOffscreenDocument,
  getTabMediaStreamId,
  injectOverlay,
  loadSavedSettings,
  reinjectActiveOverlay,
  requestOffscreenTranslation,
  saveSavedSettings,
  sendToOffscreen,
  sendToOverlay,
  sendToSidePanel,
  syncOverlayStyle,
} from './tab-bridge';
import { followVideoChange, openTranscript, recordCommittedChunks } from './transcript-recorder';
import {
  cancelPackPrompt,
  resetPackPrompt,
  schedulePackPrompt,
} from './translation-pack-prompt';

export interface StartTabOptions {
  readonly tabId: number;
  readonly lang?: TinyAsrInputLanguage;
  readonly title?: string;
  readonly translateTo?: TranslationTargetLanguage;
  readonly translationMode?: TranslationMode;
}

let activeTabId: number | null = null;
let activeTabTitle = '';
let currentStatus: SubtitleSessionStatus = 'idle';
let currentLocale: AppLocale = detectDefaultLocale();
let currentLang: TinyAsrInputLanguage = DEFAULT_SETTINGS.lang;
let detectedLang: TinyAsrLanguageCode | null = null;
let currentTranslateTo: TranslationTargetLanguage = DEFAULT_SETTINGS.translateTo;
let currentTranslationMode: TranslationMode = DEFAULT_SETTINGS.translationMode;
let translationState: TranslationState = 'off';
let translationEngine: TranslationEngine = 'none';
let lastErrorCode: SessionErrorCode | null = null;
let download: DownloadProgress | null = null;
let toggling = false;

export function getSnapshot(): TabSessionSnapshot {
  return {
    tabId: activeTabId,
    tabTitle: activeTabTitle,
    status: currentStatus,
    lang: currentLang,
    detectedLang,
    translateTo: currentTranslateTo,
    translationMode: currentTranslationMode,
    translationState,
    translationEngine,
    errorCode: lastErrorCode,
    download,
  };
}

async function persistSettings(settings: TinySubSettings): Promise<void> {
  currentLocale = settings.locale;
  currentTranslateTo = settings.translateTo;
  currentTranslationMode = settings.translationMode;
  await saveSavedSettings(settings);
}

function failStart(code: SessionErrorCode): TabSessionSnapshot {
  activeTabId = null;
  currentStatus = 'error';
  lastErrorCode = code;
  download = null;
  return getSnapshot();
}

async function beginCapturePipeline(
  tabId: number,
  settings: TinySubSettings,
  title: string,
): Promise<TabSessionSnapshot> {
  const { lang, translateTo, translationMode } = settings;
  await ensureOffscreenDocument();
  const streamId = await getTabMediaStreamId(tabId);
  activeTabId = tabId;
  activeTabTitle = title;
  currentLang = lang;
  detectedLang = lang === 'auto' ? null : lang;
  translationState = translateTo === 'off' ? 'off' : 'downloading';
  translationEngine = 'none';
  currentStatus = 'loading';
  lastErrorCode = null;
  download = null;
  resetScreenLine();
  resetPackPrompt();
  // Mã thu âm hết hạn sau vài giây: gửi đi trước, rồi mới chuẩn bị lịch sử và khung phụ đề.
  await chrome.runtime.sendMessage({
    target: 'offscreen',
    type: 'OFFSCREEN_START',
    tabId,
    streamId,
    lang,
    translateTo,
    translationMode,
  } satisfies RuntimeMessage);
  await openTranscript(tabId, lang, title);
  await syncOverlayStyle(tabId, settings);
  // Có thể đã dừng hoặc lỗi trong lúc chờ: không hiện lại khung phụ đề.
  if (!isRunningStatus(currentStatus)) return getSnapshot();
  await sendToOverlay(tabId, { target: 'overlay', type: 'OVERLAY_STATUS', status: currentStatus });
  return getSnapshot();
}

export async function startTabSubtitles(options: StartTabOptions): Promise<TabSessionSnapshot> {
  const { tabId, lang, title = '', translateTo, translationMode } = options;
  if (activeTabId !== null && activeTabId !== tabId) await stopTabSubtitles();

  const saved = await loadSavedSettings();
  const settings: TinySubSettings = {
    ...saved,
    lang: lang ?? saved.lang,
    translateTo: translateTo ?? saved.translateTo,
    translationMode: translationMode ?? saved.translationMode,
  };
  await persistSettings(settings);
  if (!(await injectOverlay(tabId))) return failStart('unsupported_page');

  try {
    return await beginCapturePipeline(tabId, settings, title);
  } catch (error: unknown) {
    console.warn('TinySub could not start subtitles:', error);
    await sendToOverlay(tabId, { target: 'overlay', type: 'OVERLAY_HIDE' });
    return failStart(toSessionErrorCode(error));
  }
}

export async function stopTabSubtitles(): Promise<TabSessionSnapshot> {
  const prevTabId = activeTabId;
  const prevLang = detectedLang ?? currentLang;
  cancelPackPrompt();
  activeTabId = null;
  activeTabTitle = '';
  currentStatus = 'idle';
  detectedLang = null;
  translationState = 'off';
  translationEngine = 'none';
  lastErrorCode = null;
  download = null;

  await sendToOffscreen({ target: 'offscreen', type: 'OFFSCREEN_STOP' });
  if (prevTabId !== null) {
    await savePendingPins(prevTabId, prevLang);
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

/** Bật/tắt bằng phím tắt; lỗi thì mở Popup vì ở đó có lời giải thích và nút Thử lại. */
export async function toggleTabSubtitles(tab: chrome.tabs.Tab): Promise<void> {
  if (toggling || tab.id === undefined) return;
  toggling = true;
  try {
    const wasRunning = activeTabId === tab.id && isRunningStatus(currentStatus);
    const snapshot = wasRunning
      ? await stopTabSubtitles()
      : await startTabSubtitles({ tabId: tab.id, title: tab.title });
    if (snapshot.status === 'error') {
      await chrome.action.openPopup();
      return;
    }
    const { locale } = await loadSavedSettings();
    const copy = getMessages(locale).session;
    const message = wasRunning ? copy.subtitlesOffToast : copy.subtitlesOnToast;
    await sendToOverlay(tab.id, { target: 'overlay', type: 'OVERLAY_TOAST', message });
  } catch (error: unknown) {
    console.warn('TinySub shortcut failed:', error);
  } finally {
    toggling = false;
  }
}

export async function retryTranslation(): Promise<void> {
  if (activeTabId === null) return;
  await sendToOffscreen({
    target: 'offscreen',
    type: 'OFFSCREEN_SET_TRANSLATION',
    translateTo: currentTranslateTo,
    translationMode: currentTranslationMode,
  });
}

export async function applySettings(settings: TinySubSettings): Promise<void> {
  await persistSettings(settings);
  if (activeTabId === null) return;
  await syncOverlayStyle(activeTabId, settings);
  await retryTranslation();
}

/** Nhận diện lại bằng ngôn ngữ khác trên cùng luồng âm thanh, lịch sử vẫn ghi tiếp. */
export async function changeSessionLanguage(lang: TinyAsrInputLanguage): Promise<void> {
  if (activeTabId === null || lang === currentLang) return;
  const savedPins = savePendingPins(activeTabId, detectedLang ?? currentLang);
  currentLang = lang;
  detectedLang = lang === 'auto' ? null : lang;
  await sendToOffscreen({ target: 'offscreen', type: 'OFFSCREEN_SET_LANGUAGE', lang });
  await savedPins;
}

export async function showActiveTabToast(message: string): Promise<void> {
  if (activeTabId === null) return;
  await sendToOverlay(activeTabId, { target: 'overlay', type: 'OVERLAY_TOAST', message });
}

/** Chữ trên video lúc luyện sẽ không khớp câu đang lặp nên ẩn đi; thoát ra thì hiện lại. */
export async function handlePracticeChange(practising: boolean): Promise<void> {
  if (activeTabId === null || !isRunningStatus(currentStatus)) return;
  if (practising) await sendToOverlay(activeTabId, { target: 'overlay', type: 'OVERLAY_HIDE' });
  else await sendToOverlay(activeTabId, { target: 'overlay', type: 'OVERLAY_STATUS', status: currentStatus });
}

function watchTranslationPack(tabId: number): void {
  if (translationState !== 'needs_download' || detectedLang === null) {
    cancelPackPrompt();
    return;
  }
  const requested = currentLang !== 'auto' || detectedLang === COMMON_SOURCE_LANG;
  schedulePackPrompt({ tabId, source: detectedLang, requested });
}

export async function handleOffscreenStatus(
  message: Extract<RuntimeMessage, { type: 'OFFSCREEN_STATUS' }>,
): Promise<void> {
  const { tabId, status } = message;
  if (activeTabId !== tabId) return;
  const prevDetected = detectedLang;
  const prevStatus = currentStatus;
  const downloadStarted = download === null && Boolean(message.download);
  download = message.download ?? null;
  currentStatus = status;
  lastErrorCode = message.errorCode ?? null;
  if (message.detectedLang !== undefined) detectedLang = message.detectedLang;
  if (message.translationState !== undefined) translationState = message.translationState;
  if (message.translationEngine !== undefined) translationEngine = message.translationEngine;

  if (status === 'error') {
    activeTabId = null;
    cancelPackPrompt();
    await sendToOverlay(tabId, { target: 'overlay', type: 'OVERLAY_HIDE' });
    await savePendingPins(tabId, detectedLang ?? currentLang);
    await flushTranscriptHistory();
    return;
  }
  watchTranslationPack(tabId);
  // Đổi chế độ dịch vẫn gửi 'listening': không được xoá phụ đề đang hiện.
  if (status !== prevStatus) {
    await sendToOverlay(tabId, { target: 'overlay', type: 'OVERLAY_STATUS', status });
  }
  if (downloadStarted) await showActiveTabToast(getMessages(currentLocale).session.firstDownload);
  if (currentLang === 'auto' && prevDetected === null && detectedLang !== null) {
    const label = getLanguagePack(detectedLang).label;
    await showActiveTabToast(getMessages(currentLocale).overlay.detectedLangToast(label));
  }
}

export async function handleOffscreenSubtitle(
  message: Extract<RuntimeMessage, { type: 'OFFSCREEN_SUBTITLE' }>,
): Promise<void> {
  const { tabId, payload, committedChunks = [] } = message;
  if (activeTabId !== tabId) return;
  noteScreenLine(payload);
  if (!isPractising()) await sendToOverlay(tabId, { target: 'overlay', type: 'OVERLAY_UPDATE', payload });
  void sendToSidePanel({
    target: 'sidepanel',
    type: 'SIDEPANEL_LIVE_PREVIEW',
    tabId,
    liveLine: payload.liveLine,
    translatedLine: payload.translatedLine,
  });

  if (committedChunks.length === 0) return;
  const cues = await recordCommittedChunks(tabId, detectedLang ?? currentLang, committedChunks);
  await settlePendingPins(cues);
  if (translationState !== 'ready') return;
  for (const cue of cues) {
    const translated = await requestOffscreenTranslation(cue.text);
    if (translated) await updateSessionCueTranslation(cue.id, translated);
  }
}

export async function handleTabUpdated(
  tabId: number,
  changeInfo: Pick<chrome.tabs.Tab, 'title' | 'url'> & { readonly status?: string },
): Promise<void> {
  if (tabId !== activeTabId) return;
  if (changeInfo.title) activeTabTitle = changeInfo.title;
  if (changeInfo.url) {
    const lang = detectedLang ?? currentLang;
    const beforeSwitch = async (): Promise<void> => {
      await savePendingPins(tabId, lang);
      await sendToOffscreen({ target: 'offscreen', type: 'OFFSCREEN_NEW_VIDEO' });
    };
    void followVideoChange({ tabId, lang, url: changeInfo.url, beforeSwitch });
  }
  if (changeInfo.status !== 'complete') return;
  const settings = await loadSavedSettings();
  if (activeTabId !== tabId) return;
  const restored = await reinjectActiveOverlay(tabId, settings, currentStatus);
  if (!restored && activeTabId === tabId) await stopTabSubtitles();
}

export async function handleTabRemoved(tabId: number): Promise<void> {
  if (tabId === activeTabId) await stopTabSubtitles();
}
