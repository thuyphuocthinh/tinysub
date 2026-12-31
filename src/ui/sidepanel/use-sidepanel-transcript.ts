import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_SETTINGS,
  EMPTY_SESSION_TRANSCRIPT,
  SESSION_TRANSCRIPT_STORAGE_KEY,
  type RuntimeMessage,
  type SessionTranscriptRecord,
  type SubtitleSessionStatus,
  type TabSessionSnapshot,
  type TinyAsrLanguageCode,
  type TranscriptCue,
  type TranslationState,
  type TranslationTargetLanguage,
} from '../../domain/tinyasr.types';
import { prepareTranslationPack } from '../../engine/translator.service';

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

function attachTranscriptListeners(
  onRecord: (record: SessionTranscriptRecord) => void,
  onPreview: (preview: LivePreviewState) => void,
): () => void {
  const handleStorageChange = (
    changes: Record<string, chrome.storage.StorageChange>,
    areaName: string,
  ): void => {
    if (areaName !== 'session') return;
    const updated = changes[SESSION_TRANSCRIPT_STORAGE_KEY]?.newValue as
      | SessionTranscriptRecord
      | undefined;
    if (updated) onRecord(updated);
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
  readonly onSnapshot: (snap: TabSessionSnapshot) => void;
  readonly onPreview: (preview: LivePreviewState) => void;
}): void {
  const { onRecord, onSnapshot, onPreview } = handlers;

  useEffect(() => {
    let disposed = false;

    const hydrate = async (): Promise<void> => {
      const [stored, snapshot] = await Promise.all([
        readStoredTranscript(),
        sendBackground<TabSessionSnapshot>({ target: 'background', type: 'GET_STATUS' }),
      ]);
      if (disposed) return;
      onRecord(stored);
      onSnapshot(snapshot);
    };
    void hydrate();

    const detachListeners = attachTranscriptListeners(onRecord, onPreview);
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
  }, [onRecord, onSnapshot, onPreview]);
}

export interface SidePanelTranscriptState {
  readonly record: SessionTranscriptRecord;
  readonly status: SubtitleSessionStatus;
  readonly detectedLang: TinyAsrLanguageCode | null;
  readonly translateTo: TranslationTargetLanguage;
  readonly translationState: TranslationState;
  readonly downloadingPack: boolean;
  readonly liveLine: string;
  readonly liveTranslatedLine: string;
  readonly actionError: string | null;
  readonly seekToCue: (cue: TranscriptCue) => Promise<void>;
  readonly toggleBookmark: (cueId: string) => Promise<void>;
  readonly clearTranscript: () => Promise<void>;
  readonly downloadTranslationPack: () => Promise<void>;
  readonly clearError: () => void;
}

function useTranscriptActions(params: {
  readonly tabId: number | null;
  readonly detectedLang: TinyAsrLanguageCode | null;
  readonly translateTo: TranslationTargetLanguage;
  readonly setActionError: (msg: string | null) => void;
}) {
  const { tabId, detectedLang, translateTo, setActionError } = params;
  const [downloadingPack, setDownloadingPack] = useState(false);

  const seekToCue = useCallback(
    async (cue: TranscriptCue): Promise<void> => {
      if (!cue.seekable || tabId === null) return;
      setActionError(null);
      const result = await sendBackground<{ readonly ok: boolean }>({
        target: 'background',
        type: 'SEEK_TAB_VIDEO',
        tabId,
        seconds: cue.startSec,
      });
      if (!result.ok) {
        setActionError('Không thể tua video trên tab này (tab có thể đã đóng hoặc tải lại).');
      }
    },
    [tabId, setActionError],
  );

  const toggleBookmark = useCallback(async (cueId: string): Promise<void> => {
    await sendBackground({ target: 'background', type: 'TOGGLE_CUE_BOOKMARK', cueId });
  }, []);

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
      if (state === 'unavailable') {
        setActionError('Trình duyệt hiện chưa hỗ trợ dịch ngoại tuyến cho cặp ngôn ngữ này.');
        return;
      }
      await sendBackground({ target: 'background', type: 'RETRY_TRANSLATION' });
    } finally {
      setDownloadingPack(false);
    }
  }, [detectedLang, translateTo, setActionError]);

  return { downloadingPack, seekToCue, toggleBookmark, clearTranscript, downloadTranslationPack };
}

export function useSidePanelTranscript(): SidePanelTranscriptState {
  const [record, setRecord] = useState<SessionTranscriptRecord>(EMPTY_SESSION_TRANSCRIPT);
  const [snapshot, setSnapshot] = useState<TabSessionSnapshot>(INITIAL_SNAPSHOT);
  const [preview, setPreview] = useState<LivePreviewState>(EMPTY_LIVE_PREVIEW);
  const [actionError, setActionError] = useState<string | null>(null);

  const handleSnapshot = useCallback((next: TabSessionSnapshot) => {
    setSnapshot(next);
    if (next.status === 'error' && next.errorMessage) setActionError(next.errorMessage);
  }, []);

  useTranscriptSubscriptions({
    onRecord: setRecord,
    onSnapshot: handleSnapshot,
    onPreview: setPreview,
  });

  const actions = useTranscriptActions({
    tabId: record.tabId,
    detectedLang: snapshot.detectedLang,
    translateTo: snapshot.translateTo,
    setActionError,
  });

  return {
    record,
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
