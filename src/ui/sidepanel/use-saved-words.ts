import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  findSavedWord,
  hasExample,
  normalizeSavedWords,
  removeExample,
  restoreWord,
  SAVED_WORDS_STORAGE_KEY,
  saveWord,
  type SavedWord,
  type WordToSave,
} from '../../domain/saved-words';

const UNDO_VISIBLE_MS = 10_000;

export type SaveProblem = 'full' | 'failed';

export interface SavedWordsState {
  readonly words: readonly SavedWord[];
  /** Từ vừa xóa còn hoàn tác được, hoặc null khi đã hết hạn. */
  readonly removed: SavedWord | null;
  /** Lưu câu này hoặc bỏ lưu nếu đã có; trả về lý do khi không lưu được. */
  readonly toggle: (word: WordToSave) => Promise<SaveProblem | null>;
  readonly remove: (word: SavedWord) => Promise<SaveProblem | null>;
  readonly undoRemove: () => Promise<SaveProblem | null>;
}

type Edit = (words: readonly SavedWord[]) => readonly SavedWord[] | null;

/** Đọc lại rồi mới ghi, mỗi lúc một bên: hai cửa sổ cùng lưu thì không mất từ của nhau. */
async function editStored(edit: Edit): Promise<SaveProblem | null> {
  try {
    return await navigator.locks.request(SAVED_WORDS_STORAGE_KEY, async () => {
      const stored = await chrome.storage.local.get(SAVED_WORDS_STORAGE_KEY);
      const words = edit(normalizeSavedWords(stored[SAVED_WORDS_STORAGE_KEY]));
      if (!words) return 'full';
      await chrome.storage.local.set({ [SAVED_WORDS_STORAGE_KEY]: words });
      return null;
    });
  } catch (error: unknown) {
    console.warn('[TinySub sidepanel] Saving words failed:', error);
    return 'failed';
  }
}

function toggleWord(word: WordToSave): Promise<SaveProblem | null> {
  const { headword, example } = word;
  return editStored((words) =>
    hasExample(findSavedWord(words, headword), example.line)
      ? removeExample(words, headword, example.line)
      : saveWord(words, word, Date.now()),
  );
}

function useStoredWords(): readonly SavedWord[] {
  const [words, setWords] = useState<readonly SavedWord[]>([]);
  useEffect(() => {
    let disposed = false;
    void chrome.storage.local.get(SAVED_WORDS_STORAGE_KEY).then((stored) => {
      if (!disposed) setWords(normalizeSavedWords(stored[SAVED_WORDS_STORAGE_KEY]));
    });
    const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string): void => {
      const change = changes[SAVED_WORDS_STORAGE_KEY];
      if (area === 'local' && change) setWords(normalizeSavedWords(change.newValue));
    };
    chrome.storage.onChanged.addListener(onChanged);
    return () => {
      disposed = true;
      chrome.storage.onChanged.removeListener(onChanged);
    };
  }, []);
  return words;
}

export function useSavedWords(): SavedWordsState {
  const words = useStoredWords();
  const [removed, setRemoved] = useState<SavedWord | null>(null);

  useEffect(() => {
    if (!removed) return undefined;
    const timer = window.setTimeout(() => setRemoved(null), UNDO_VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [removed]);

  const remove = useCallback(async (word: SavedWord): Promise<SaveProblem | null> => {
    const problem = await editStored((stored) => stored.filter(({ headword }) => headword !== word.headword));
    if (!problem) setRemoved(word);
    return problem;
  }, []);

  const undoRemove = useCallback(async (): Promise<SaveProblem | null> => {
    if (!removed) return null;
    const problem = await editStored((stored) => restoreWord(stored, removed));
    if (!problem) setRemoved(null);
    return problem;
  }, [removed]);

  return useMemo(() => ({ words, removed, toggle: toggleWord, remove, undoRemove }), [words, removed, remove, undoRemove]);
}

/** Cửa sổ chứa Side Panel này có phải cửa sổ ẩn danh không. */
export function usePrivateWindow(): boolean {
  const [isPrivate, setIsPrivate] = useState(false);
  useEffect(() => {
    void chrome.windows.getCurrent().then((current) => setIsPrivate(current.incognito));
  }, []);
  return isPrivate;
}
