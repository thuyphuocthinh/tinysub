import { useEffect } from 'react';
import {
  normalizeStudioDraft,
  STUDIO_DRAFT_STORAGE_KEY,
  type StudioDraft,
} from '../../../domain/studio-draft';
import { usePrivateWindow } from '../use-saved-words';

const SAVE_DELAY_MS = 400;

export async function readStudioDraft(): Promise<StudioDraft | null> {
  const stored = await chrome.storage.local.get(STUDIO_DRAFT_STORAGE_KEY);
  return normalizeStudioDraft(stored[STUDIO_DRAFT_STORAGE_KEY]);
}

export function removeStudioDraft(): void {
  void chrome.storage.local.remove(STUDIO_DRAFT_STORAGE_KEY);
}

/** Cửa sổ ẩn danh thì không ghi gì xuống đĩa. */
export function useStudioDraftSaving(draft: StudioDraft | null): void {
  const isPrivate = usePrivateWindow();
  useEffect(() => {
    if (!draft || isPrivate) return undefined;
    const timer = window.setTimeout(() => {
      chrome.storage.local
        .set({ [STUDIO_DRAFT_STORAGE_KEY]: draft })
        .catch((error: unknown) => console.warn('[TinySub sidepanel] Draft not saved:', error));
    }, SAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [draft, isPrivate]);
}
