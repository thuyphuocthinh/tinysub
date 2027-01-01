import { useCallback, useEffect, useState } from 'react';
import { detectDefaultLocale, getMessages, resolveLocale } from '../../domain/i18n';
import {
  DEFAULT_SETTINGS,
  EMPTY_SESSION_TRANSCRIPT,
  SESSION_TRANSCRIPT_STORAGE_KEY,
  type AppLocale,
  type DownloadProgress,
  type RuntimeMessage,
  type SessionTranscriptRecord,
  type SubtitleDisplayMode,
  type SubtitleSessionStatus,
  type TabSessionSnapshot,
  type TinyAsrLanguageCode,
  type TinySubSettings,
  type TranscriptCue,
  type TranslationEngine,
  type TranslationMode,
  type TranslationState,
  type TranslationTargetLanguage,
} from '../../domain/tinyasr.types';
import { normalizeRecord } from '../../domain/transcript-history';
import {
  resolveSubtitleDisplayMode,
  resolveTranslateTo,
  resolveTranslationMode,
} from '../../domain/translation-policy';
import { prepareTranslationPack } from '../../engine/translator.service';

const SETTINGS_STORAGE_KEY = 'tinysub_settings';
const STATUS_SYNC_MS = 1_000;

interface LivePreviewState {
  readonly liveLine: string;
  readonly translatedLine: string;
}

interface SyncedUiPrefs {
  readonly locale: AppLocale;
  readonly displayMode: SubtitleDisplayMode;
}

const EMPTY_LIVE_PREVIEW: LivePreviewState = { liveLine: '', translatedLine: '' };

const INITIAL_SNAPSHOT: TabSessionSnapshot = {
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

async function sendBackground<T>(
  message: Extract<RuntimeMessage, { target: 'background' }>,
): Promise<T> {
  return chrome.runtime.sendMessage(message) as Promise<T>;
}

async function readStoredTranscript(): Promise<SessionTranscriptRecord> {
  const stored = await chrome.storage.session.get(SESSION_TRANSCRIPT_STORAGE_KEY);
  return normalizeRecord(stored[SESSION_TRANSCRIPT_STORAGE_KEY]);
}

async function readSavedSettings(): Promise<TinySubSettings> {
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

async function persistSettingsPatch(patch: Partial<TinySubSettings>): Promise<void> {
  const saved = await readSavedSettings();
  await sendBackground({
    target: 'background',
    type: 'UPDATE_SETTINGS',
    settings: { ...saved, ...patch },
  });
}

async function requestTabSeek(tabId: number, seconds: number): Promise<boolean> {
  const res = await sendBackground<{ readonly ok: boolean }>({
    target: 'background',
    type: 'SEEK_TAB_VIDEO',
    tabId,
    seconds,
  });
  return res.ok;
}

function attachTranscriptListeners(
  onRecord: (record: SessionTranscriptRecord) => void,
  onPrefs: (prefs: SyncedUiPrefs) => void,
  onPreview: (preview: LivePreviewState) => void,
): () => void {
  const handleStorageChange = (
    changes: Record<string, chrome.storage.StorageChange>,
    areaName: string,
  ): void => {
    if (areaName === 'session') {
      const updated: unknown = changes[SESSION_TRANSCRIPT_STORAGE_KEY]?.newValue;
      if (updated) onRecord(normalizeRecord(updated));
      return;
    }
    if (areaName === 'local') {
      const saved = changes[SETTINGS_STORAGE_KEY]?.newValue as Partial<TinySubSettings> | undefined;
      if (saved) {
        onPrefs({
          locale: resolveLocale(saved.locale),
          displayMode: resolveSubtitleDisplayMode(saved.displayMode),
        });
      }
    }
  };

  const handleRuntimeMessage = (message: RuntimeMessage): boolean => {
    if (message?.target === 'sidepanel' && message.type === 'SIDEPANEL_LIVE_PREVIEW') {
      onPreview({ liveLine: message.liveLine, translatedLine: message.translatedLine ?? '' });
    }
    return false;
  };

  chrome.storage.onChanged.addListener(handleStorageChange);
  chrome.runtime.onMessage.addListener(handleRuntimeMessage);
  return () => {
    chrome.storage.onChanged.removeListener(handleStorageChange);
    chrome.runtime.onMessage.removeListener(handleRuntimeMessage);
  };
}

function useTranscriptSubscriptions(handlers: {
  readonly onRecord: (record: SessionTranscriptRecord) => void;
  readonly onPrefs: (prefs: SyncedUiPrefs) => void;
  readonly onSnapshot: (snap: TabSessionSnapshot) => void;
  readonly onPreview: (preview: LivePreviewState) => void;
}): void {
  const { onRecord, onPrefs, onSnapshot, onPreview } = handlers;

  useEffect(() => {
    let disposed = false;

    const hydrate = async (): Promise<void> => {
      const [stored, savedSettings, snapshot] = await Promise.all([
        readStoredTranscript(),
        readSavedSettings(),
        sendBackground<TabSessionSnapshot>({ target: 'background', type: 'GET_STATUS' }),
      ]);
      if (disposed) return;
      onRecord(stored);
      onPrefs({ locale: savedSettings.locale, displayMode: savedSettings.displayMode });
      onSnapshot(snapshot);
    };
    void hydrate();

    const detachListeners = attachTranscriptListeners(onRecord, onPrefs, onPreview);
    const pollId = window.setInterval(() => {
      void sendBackground<TabSessionSnapshot>({ target: 'background', type: 'GET_STATUS' })
        .then((snap) => {
          if (disposed) return;
          onSnapshot(snap);
          if (snap.status !== 'listening') onPreview(EMPTY_LIVE_PREVIEW);
        })
        .catch((error: unknown) => {
          if (!disposed) console.warn('[TinySub sidepanel] Status sync skipped:', error);
        });
    }, STATUS_SYNC_MS);

    return () => {
      disposed = true;
      window.clearInterval(pollId);
      detachListeners();
    };
  }, [onRecord, onPrefs, onSnapshot, onPreview]);
}

export interface SidePanelTranscriptState {
  readonly record: SessionTranscriptRecord;
  readonly locale: AppLocale;
  readonly displayMode: SubtitleDisplayMode;
  readonly status: SubtitleSessionStatus;
  readonly download: DownloadProgress | null;
  readonly detectedLang: TinyAsrLanguageCode | null;
  readonly translateTo: TranslationTargetLanguage;
  readonly translationState: TranslationState;
  readonly translationEngine: TranslationEngine;
  readonly downloadingPack: boolean;
  readonly liveLine: string;
  readonly liveTranslatedLine: string;
  readonly actionError: string | null;
  readonly toggleLocale: () => Promise<void>;
  readonly setDisplayMode: (mode: SubtitleDisplayMode) => Promise<void>;
  readonly seekToCue: (cue: TranscriptCue) => Promise<void>;
  readonly toggleBookmark: (cueId: string) => Promise<void>;
  readonly downloadTranslationPack: () => Promise<void>;
  readonly clearError: () => void;
}

interface TranscriptActionParams {
  readonly tabId: number | null;
  readonly locale: AppLocale;
  readonly detectedLang: TinyAsrLanguageCode | null;
  readonly translateTo: TranslationTargetLanguage;
  readonly translationMode: TranslationMode;
  readonly setPrefs: (updater: (cur: SyncedUiPrefs) => SyncedUiPrefs) => void;
  readonly setActionError: (msg: string | null) => void;
}

function useTranscriptActions(params: TranscriptActionParams) {
  const { tabId, locale, detectedLang, translateTo, translationMode } = params;
  const { setPrefs, setActionError } = params;
  const [downloadingPack, setDownloadingPack] = useState(false);

  const toggleLocale = useCallback(async (): Promise<void> => {
    const nextLocale: AppLocale = locale === 'vi' ? 'en' : 'vi';
    setPrefs((cur) => ({ ...cur, locale: nextLocale }));
    await persistSettingsPatch({ locale: nextLocale });
  }, [locale, setPrefs]);

  const setDisplayMode = useCallback(
    async (mode: SubtitleDisplayMode): Promise<void> => {
      setPrefs((cur) => ({ ...cur, displayMode: mode }));
      await persistSettingsPatch({ displayMode: mode });
    },
    [setPrefs],
  );

  const seekToCue = useCallback(
    async (cue: TranscriptCue): Promise<void> => {
      if (!cue.seekable || tabId === null) return;
      setActionError(null);
      if (!(await requestTabSeek(tabId, cue.startSec))) {
        setActionError(getMessages(locale).sidepanel.seekFailedError);
      }
    },
    [tabId, locale, setActionError],
  );

  const toggleBookmark = useCallback(
    (cueId: string) => sendBackground<void>({ target: 'background', type: 'TOGGLE_CUE_BOOKMARK', cueId }),
    [],
  );

  const downloadTranslationPack = useCallback(async (): Promise<void> => {
    if (!detectedLang || translateTo === 'off') return;
    setDownloadingPack(true);
    setActionError(null);
    try {
      const state = await prepareTranslationPack(detectedLang, translateTo, { mode: translationMode });
      if (state === 'unavailable') setActionError(getMessages(locale).popup.translationUnavailable);
      else await sendBackground({ target: 'background', type: 'RETRY_TRANSLATION' });
    } finally {
      setDownloadingPack(false);
    }
  }, [detectedLang, translateTo, translationMode, locale, setActionError]);

  return { downloadingPack, toggleLocale, setDisplayMode, seekToCue, toggleBookmark, downloadTranslationPack };
}

function describeSessionError(snapshot: TabSessionSnapshot, locale: AppLocale): string | null {
  if (snapshot.status !== 'error' || !snapshot.errorCode) return null;
  const copy = getMessages(locale).session;
  return `${copy.errors[snapshot.errorCode]} ${copy.retryFromPopup}`;
}

export function useSidePanelTranscript(): SidePanelTranscriptState {
  const [record, setRecord] = useState<SessionTranscriptRecord>(EMPTY_SESSION_TRANSCRIPT);
  const [prefs, setPrefs] = useState<SyncedUiPrefs>(() => ({
    locale: detectDefaultLocale(),
    displayMode: DEFAULT_SETTINGS.displayMode,
  }));
  const [snapshot, setSnapshot] = useState<TabSessionSnapshot>(INITIAL_SNAPSHOT);
  const [preview, setPreview] = useState<LivePreviewState>(EMPTY_LIVE_PREVIEW);
  const [actionError, setActionError] = useState<string | null>(null);
  const [errorDismissed, setErrorDismissed] = useState(false);

  const handleSnapshot = useCallback((next: TabSessionSnapshot) => {
    setSnapshot(next);
    if (next.status !== 'error') setErrorDismissed(false);
  }, []);

  useTranscriptSubscriptions({
    onRecord: setRecord,
    onPrefs: setPrefs,
    onSnapshot: handleSnapshot,
    onPreview: setPreview,
  });

  const actions = useTranscriptActions({
    tabId: record.tabId,
    locale: prefs.locale,
    detectedLang: snapshot.detectedLang,
    translateTo: snapshot.translateTo,
    translationMode: snapshot.translationMode,
    setPrefs,
    setActionError,
  });

  return {
    record,
    locale: prefs.locale,
    displayMode: prefs.displayMode,
    status: snapshot.status,
    download: snapshot.download,
    detectedLang: snapshot.detectedLang,
    translateTo: snapshot.translateTo,
    translationState: snapshot.translationState,
    translationEngine: snapshot.translationEngine,
    liveLine: preview.liveLine,
    liveTranslatedLine: preview.translatedLine,
    actionError: actionError ?? (errorDismissed ? null : describeSessionError(snapshot, prefs.locale)),
    clearError: () => {
      setActionError(null);
      setErrorDismissed(true);
    },
    ...actions,
  };
}
