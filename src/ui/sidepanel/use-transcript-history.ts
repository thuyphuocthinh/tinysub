import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  HISTORY_SAVE_FAILED_KEY,
  TRANSCRIPT_HISTORY_STORAGE_KEY,
  type RuntimeMessage,
  type SessionTranscriptRecord,
} from '../../domain/tinyasr.types';
import { normalizeHistory } from '../../domain/transcript-history';

const UNDO_VISIBLE_MS = 10_000;

async function sendCommand<T>(message: RuntimeMessage): Promise<T> {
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

export interface ClearedNotice {
  readonly scope: 'current' | 'past';
  readonly count: number;
}

export interface TranscriptHistoryState {
  /** Các phiên đã cất, không gồm phiên đang mở ở màn hình chính. */
  readonly sessions: readonly SessionTranscriptRecord[];
  readonly saveFailed: boolean;
  /** Phần vừa xoá còn hoàn tác được, hoặc null khi đã hết hạn. */
  readonly cleared: ClearedNotice | null;
  readonly clearCurrent: () => Promise<void>;
  readonly deleteSession: (sessionId: string) => Promise<void>;
  readonly undoClear: () => Promise<void>;
  readonly clearAll: () => Promise<void>;
}

export function useTranscriptHistory(currentId: string): TranscriptHistoryState {
  const { sessions, saveFailed } = useStoredHistory();
  const [cleared, setCleared] = useState<ClearedNotice | null>(null);

  useEffect(() => {
    if (!cleared) return undefined;
    const timer = window.setTimeout(() => setCleared(null), UNDO_VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [cleared]);

  const clearCurrent = useCallback(async (): Promise<void> => {
    const { count } = await sendCommand<{ readonly count: number }>({ target: 'background', type: 'CLEAR_TRANSCRIPT' });
    if (count > 0) setCleared({ scope: 'current', count });
  }, []);

  const deleteSession = useCallback(async (sessionId: string): Promise<void> => {
    const { count } = await sendCommand<{ readonly count: number }>({ target: 'background', type: 'DELETE_PAST_SESSION', sessionId });
    if (count > 0) setCleared({ scope: 'past', count });
  }, []);

  const undoClear = useCallback(async (): Promise<void> => {
    setCleared(null);
    await sendCommand({ target: 'background', type: 'RESTORE_TRANSCRIPT' });
  }, []);

  const clearAll = useCallback(async (): Promise<void> => {
    setCleared(null);
    await sendCommand({ target: 'background', type: 'CLEAR_ALL_TRANSCRIPTS' });
  }, []);

  const past = useMemo(
    // Sắp theo ngày đang hiện, để Hoàn tác đưa phiên về đúng chỗ cũ.
    () => sessions.filter((item) => item.id !== currentId).sort((a, b) => b.startedAt - a.startedAt),
    [sessions, currentId],
  );
  return {
    sessions: past,
    saveFailed,
    cleared,
    clearCurrent,
    deleteSession,
    undoClear,
    clearAll,
  };
}
