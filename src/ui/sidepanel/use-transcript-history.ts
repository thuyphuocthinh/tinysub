import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  HISTORY_SAVE_FAILED_KEY,
  TRANSCRIPT_HISTORY_STORAGE_KEY,
  type RuntimeMessage,
  type SessionTranscriptRecord,
} from '../../domain/tinyasr.types';
import { normalizeHistory } from '../../domain/transcript-history';

const UNDO_VISIBLE_MS = 10_000;

type HistoryCommand = 'CLEAR_TRANSCRIPT' | 'RESTORE_TRANSCRIPT' | 'CLEAR_ALL_TRANSCRIPTS';

async function sendCommand<T>(type: HistoryCommand): Promise<T> {
  const message: RuntimeMessage = { target: 'background', type };
  return chrome.runtime.sendMessage(message) as Promise<T>;
}

interface StoredHistory {
  readonly sessions: readonly SessionTranscriptRecord[];
  readonly saveFailed: boolean;
}

function useStoredHistory(): StoredHistory {
  const [sessions, setSessions] = useState<readonly SessionTranscriptRecord[]>([]);
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    let disposed = false;
    const hydrate = async (): Promise<void> => {
      const [local, session] = await Promise.all([
        chrome.storage.local.get(TRANSCRIPT_HISTORY_STORAGE_KEY),
        chrome.storage.session.get(HISTORY_SAVE_FAILED_KEY),
      ]);
      if (disposed) return;
      setSessions(normalizeHistory(local[TRANSCRIPT_HISTORY_STORAGE_KEY]));
      setSaveFailed(session[HISTORY_SAVE_FAILED_KEY] === true);
    };
    void hydrate();

    const onChanged = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string,
    ): void => {
      const history = changes[TRANSCRIPT_HISTORY_STORAGE_KEY];
      if (area === 'local' && history) setSessions(normalizeHistory(history.newValue));
      const failed = changes[HISTORY_SAVE_FAILED_KEY];
      if (area === 'session' && failed) setSaveFailed(failed.newValue === true);
    };
    chrome.storage.onChanged.addListener(onChanged);
    return () => {
      disposed = true;
      chrome.storage.onChanged.removeListener(onChanged);
    };
  }, []);

  return { sessions, saveFailed };
}

export interface TranscriptHistoryState {
  /** Các phiên đã cất, không gồm phiên đang mở ở màn hình chính. */
  readonly sessions: readonly SessionTranscriptRecord[];
  readonly saveFailed: boolean;
  /** Số câu vừa xoá còn hoàn tác được, hoặc null khi đã hết hạn. */
  readonly clearedCount: number | null;
  readonly clearCurrent: () => Promise<void>;
  readonly undoClear: () => Promise<void>;
  readonly clearAll: () => Promise<void>;
}

export function useTranscriptHistory(currentId: string): TranscriptHistoryState {
  const { sessions, saveFailed } = useStoredHistory();
  const [cleared, setCleared] = useState<{ readonly count: number } | null>(null);

  useEffect(() => {
    if (!cleared) return undefined;
    const timer = window.setTimeout(() => setCleared(null), UNDO_VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [cleared]);

  const clearCurrent = useCallback(async (): Promise<void> => {
    const { count } = await sendCommand<{ readonly count: number }>('CLEAR_TRANSCRIPT');
    if (count > 0) setCleared({ count });
  }, []);

  const undoClear = useCallback(async (): Promise<void> => {
    setCleared(null);
    await sendCommand('RESTORE_TRANSCRIPT');
  }, []);

  const clearAll = useCallback(async (): Promise<void> => {
    setCleared(null);
    await sendCommand('CLEAR_ALL_TRANSCRIPTS');
  }, []);

  const past = useMemo(
    () => sessions.filter((item) => item.id !== currentId),
    [sessions, currentId],
  );
  return {
    sessions: past,
    saveFailed,
    clearedCount: cleared?.count ?? null,
    clearCurrent,
    undoClear,
    clearAll,
  };
}
