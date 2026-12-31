import { useCallback, useEffect, useState } from 'react';
import { detectDefaultLocale, getMessages, resolveLocale } from '../../domain/i18n';
import {
  DEFAULT_SETTINGS,
  EMPTY_SESSION_TRANSCRIPT,
  SESSION_TRANSCRIPT_STORAGE_KEY,
  type AppLocale,
  type RuntimeMessage,
  type SessionTranscriptRecord,
  type SubtitleSessionStatus,
  type TabSessionSnapshot,
  type TinyAsrLanguageCode,
  type TinySubSettings,
  type TranscriptCue,
  type TranslationState,
  type TranslationTargetLanguage,
} from '../../domain/tinyasr.types';
import { prepareTranslationPack } from '../../engine/translator.service';

const SETTINGS_STORAGE_KEY = 'tinysub_settings';
const STATUS_SYNC_MS = 1_000;

interface LivePreviewState {
  readonly liveLine: string;
  readonly translatedLine: string;
}

const EMPTY_LIVE_PREVIEW: LivePreviewState = { liveLine: '', translatedLine: '' };

const INITIAL_SNAPSHOT: TabSessionSnapshot = {
  tabId: null,
  status: 'idle',
  lang: DEFAULT_SETTINGS.lang,
  detectedLang: null,
  translateTo: DEFAULT_SETTINGS.translateTo,
  translationState: 'off',
  errorMessage: null,
};

async function sendBackground<T>(
  message: Extract<RuntimeMessage, { target: 'background' }>,
): Promise<T> {
  return chrome.runtime.sendMessage(message) as Promise<T>;
}

async function readStoredTranscript(): Promise<SessionTranscriptRecord> {
  const stored = await chrome.storage.session.get(SESSION_TRANSCRIPT_STORAGE_KEY);
  const candidate = stored[SESSION_TRANSCRIPT_STORAGE_KEY] as SessionTranscriptRecord | undefined;
  return candidate ?? EMPTY_SESSION_TRANSCRIPT;
}

async function readSavedSettings(): Promise<TinySubSettings> {
  const stored = await chrome.storage.local.get(SETTINGS_STORAGE_KEY);
  const saved = stored[SETTINGS_STORAGE_KEY] as Partial<TinySubSettings> | undefined;
  return {
    locale: resolveLocale(saved?.locale),
    lang: saved?.lang ?? DEFAULT_SETTINGS.lang,
    translateTo: saved?.translateTo ?? DEFAULT_SETTINGS.translateTo,
    fontSizePx: saved?.fontSizePx ?? DEFAULT_SETTINGS.fontSizePx,
    backdrop: saved?.backdrop ?? DEFAULT_SETTINGS.backdrop,
  };
}

function attachTranscriptListeners(
  onRecord: (record: SessionTranscriptRecord) => void,
  onLocale: (locale: AppLocale) => void,
  onPreview: (preview: LivePreviewState) => void,
): () => void {
  const handleStorageChange = (
    changes: Record<string, chrome.storage.StorageChange>,
    areaName: string,
  ): void => {
    if (areaName === 'session') {
      const updated = changes[SESSION_TRANSCRIPT_STORAGE_KEY]?.newValue as
        | SessionTranscriptRecord
        | undefined;
      if (updated) onRecord(updated);
      return;
    }
    if (areaName === 'local') {
      const saved = changes[SETTINGS_STORAGE_KEY]?.newValue as Partial<TinySubSettings> | undefined;
      if (saved?.locale) onLocale(resolveLocale(saved.locale));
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
  readonly onLocale: (locale: AppLocale) => void;
  readonly onSnapshot: (snap: TabSessionSnapshot) => void;
  readonly onPreview: (preview: LivePreviewState) => void;
}): void {
  const { onRecord, onLocale, onSnapshot, onPreview } = handlers;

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
      onLocale(savedSettings.locale);
      onSnapshot(snapshot);
    };
    void hydrate();

    const detachListeners = attachTranscriptListeners(onRecord, onLocale, onPreview);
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
  }, [onRecord, onLocale, onSnapshot, onPreview]);
}

export interface SidePanelTranscriptState {
  readonly record: SessionTranscriptRecord;
  readonly locale: AppLocale;
  readonly status: SubtitleSessionStatus;
  readonly detectedLang: TinyAsrLanguageCode | null;
  readonly translateTo: TranslationTargetLanguage;
  readonly translationState: TranslationState;
  readonly downloadingPack: boolean;
  readonly liveLine: string;
  readonly liveTranslatedLine: string;
  readonly actionError: string | null;
  readonly toggleLocale: () => Promise<void>;
  readonly seekToCue: (cue: TranscriptCue) => Promise<void>;
  readonly toggleBookmark: (cueId: string) => Promise<void>;
  readonly clearTranscript: () => Promise<void>;
  readonly downloadTranslationPack: () => Promise<void>;
  readonly clearError: () => void;
}

interface TranscriptActionParams {
  readonly tabId: number | null;
  readonly locale: AppLocale;
  readonly detectedLang: TinyAsrLanguageCode | null;
  readonly translateTo: TranslationTargetLanguage;
  readonly setLocale: (locale: AppLocale) => void;
  readonly setActionError: (msg: string | null) => void;
}

function useTranscriptActions(params: TranscriptActionParams) {
  const { tabId, locale, detectedLang, translateTo, setLocale, setActionError } = params;
  const [downloadingPack, setDownloadingPack] = useState(false);

  const toggleLocale = useCallback(async (): Promise<void> => {
    const nextLocale: AppLocale = locale === 'vi' ? 'en' : 'vi';
    setLocale(nextLocale);
    const saved = await readSavedSettings();
    await sendBackground({ target: 'background', type: 'UPDATE_SETTINGS', settings: { ...saved, locale: nextLocale } });
  }, [locale, setLocale]);

  const seekToCue = useCallback(
    async (cue: TranscriptCue): Promise<void> => {
      if (!cue.seekable || tabId === null) return;
      setActionError(null);
      const res = await sendBackground<{ readonly ok: boolean }>({
        target: 'background',
        type: 'SEEK_TAB_VIDEO',
        tabId,
        seconds: cue.startSec,
      });
      if (!res.ok) setActionError(getMessages(locale).sidepanel.seekFailedError);
    },
    [tabId, locale, setActionError],
  );

  const toggleBookmark = useCallback(
    (cueId: string) => sendBackground<void>({ target: 'background', type: 'TOGGLE_CUE_BOOKMARK', cueId }),
    [],
  );

  const clearTranscript = useCallback(async (): Promise<void> => {
    setActionError(null);
    await sendBackground({ target: 'background', type: 'CLEAR_TRANSCRIPT' });
  }, [setActionError]);

  const downloadTranslationPack = useCallback(async (): Promise<void> => {
    if (!detectedLang || translateTo === 'off') return;
    setDownloadingPack(true);
    setActionError(null);
    try {
      const state = await prepareTranslationPack(detectedLang, translateTo);
      if (state === 'unavailable') setActionError(getMessages(locale).popup.translationUnavailable);
      else await sendBackground({ target: 'background', type: 'RETRY_TRANSLATION' });
    } finally {
      setDownloadingPack(false);
    }
  }, [detectedLang, translateTo, locale, setActionError]);

  return { downloadingPack, toggleLocale, seekToCue, toggleBookmark, clearTranscript, downloadTranslationPack };
}

export function useSidePanelTranscript(): SidePanelTranscriptState {
  const [record, setRecord] = useState<SessionTranscriptRecord>(EMPTY_SESSION_TRANSCRIPT);
  const [locale, setLocale] = useState<AppLocale>(() => detectDefaultLocale());
  const [snapshot, setSnapshot] = useState<TabSessionSnapshot>(INITIAL_SNAPSHOT);
  const [preview, setPreview] = useState<LivePreviewState>(EMPTY_LIVE_PREVIEW);
  const [actionError, setActionError] = useState<string | null>(null);

  const handleSnapshot = useCallback((next: TabSessionSnapshot) => {
    setSnapshot(next);
    if (next.status === 'error' && next.errorMessage) setActionError(next.errorMessage);
  }, []);

  useTranscriptSubscriptions({
    onRecord: setRecord,
    onLocale: setLocale,
    onSnapshot: handleSnapshot,
    onPreview: setPreview,
  });

  const actions = useTranscriptActions({
    tabId: record.tabId,
    locale,
    detectedLang: snapshot.detectedLang,
    translateTo: snapshot.translateTo,
    setLocale,
    setActionError,
  });

  return {
    record,
    locale,
    status: snapshot.status,
    detectedLang: snapshot.detectedLang,
    translateTo: snapshot.translateTo,
    translationState: snapshot.translationState,
    liveLine: preview.liveLine,
    liveTranslatedLine: preview.translatedLine,
    actionError,
    clearError: () => setActionError(null),
    ...actions,
  };
}
