import { useCallback, useEffect, useState } from 'react';
import {
  EMPTY_SESSION_TRANSCRIPT,
  SESSION_TRANSCRIPT_STORAGE_KEY,
  type RuntimeMessage,
  type SessionTranscriptRecord,
  type SubtitleSessionStatus,
  type TabSessionSnapshot,
  type TranscriptCue,
} from '../../domain/tinyasr.types';

const STATUS_SYNC_MS = 1_000;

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
  onLiveLine: (line: string) => void,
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
      onLiveLine(message.liveLine);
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
  readonly onStatus: (status: SubtitleSessionStatus, err: string | null) => void;
  readonly onLiveLine: (line: string) => void;
}): void {
  const { onRecord, onStatus, onLiveLine } = handlers;

  useEffect(() => {
    let disposed = false;

    const hydrate = async (): Promise<void> => {
      const [stored, snapshot] = await Promise.all([
        readStoredTranscript(),
        sendBackground<TabSessionSnapshot>({ target: 'background', type: 'GET_STATUS' }),
      ]);
      if (disposed) return;
      onRecord(stored);
      onStatus(snapshot.status, snapshot.errorMessage);
    };
    void hydrate();

    const detachListeners = attachTranscriptListeners(onRecord, onLiveLine);
    const pollId = window.setInterval(() => {
      void sendBackground<TabSessionSnapshot>({ target: 'background', type: 'GET_STATUS' })
        .then((snap) => {
          if (disposed) return;
          onStatus(snap.status, snap.errorMessage);
          if (snap.status !== 'listening') onLiveLine('');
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
  }, [onRecord, onStatus, onLiveLine]);
}

export interface SidePanelTranscriptState {
  readonly record: SessionTranscriptRecord;
  readonly status: SubtitleSessionStatus;
  readonly liveLine: string;
  readonly actionError: string | null;
  readonly seekToCue: (cue: TranscriptCue) => Promise<void>;
  readonly toggleBookmark: (cueId: string) => Promise<void>;
  readonly clearTranscript: () => Promise<void>;
  readonly clearError: () => void;
}

export function useSidePanelTranscript(): SidePanelTranscriptState {
  const [record, setRecord] = useState<SessionTranscriptRecord>(EMPTY_SESSION_TRANSCRIPT);
  const [status, setStatus] = useState<SubtitleSessionStatus>('idle');
  const [liveLine, setLiveLine] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const handleStatus = useCallback((nextStatus: SubtitleSessionStatus, err: string | null) => {
    setStatus(nextStatus);
    if (nextStatus === 'error' && err) setActionError(err);
  }, []);

  useTranscriptSubscriptions({
    onRecord: setRecord,
    onStatus: handleStatus,
    onLiveLine: setLiveLine,
  });

  const seekToCue = useCallback(
    async (cue: TranscriptCue): Promise<void> => {
      if (!cue.seekable || record.tabId === null) return;
      setActionError(null);
      const result = await sendBackground<{ readonly ok: boolean }>({
        target: 'background',
        type: 'SEEK_TAB_VIDEO',
        tabId: record.tabId,
        seconds: cue.startSec,
      });
      if (!result.ok) {
        setActionError('Không thể tua video trên tab này (tab có thể đã đóng hoặc tải lại).');
      }
    },
    [record.tabId],
  );

  const toggleBookmark = useCallback(async (cueId: string): Promise<void> => {
    await sendBackground({ target: 'background', type: 'TOGGLE_CUE_BOOKMARK', cueId });
  }, []);

  const clearTranscript = useCallback(async (): Promise<void> => {
    setActionError(null);
    await sendBackground({ target: 'background', type: 'CLEAR_TRANSCRIPT' });
  }, []);

  return {
    record,
    status,
    liveLine,
    actionError,
    seekToCue,
    toggleBookmark,
    clearTranscript,
    clearError: () => setActionError(null),
  };
}
