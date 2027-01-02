import { useEffect, useRef, useState, type RefObject } from 'react';
import type { TranscriptCue } from '../../../domain/tinyasr.types';

/** Người dùng vừa tự cuộn thì để yên cho họ đọc. */
const LEAVE_ALONE_MS = 4_000;
const USER_SCROLL_EVENTS = ['wheel', 'touchmove', 'pointerdown', 'keydown'] as const;

export interface PlaybackFollower {
  readonly listRef: RefObject<HTMLDivElement | null>;
  readonly activeId: string | null;
  readonly syncTime: (seconds: number) => void;
}

/** Tô câu đang phát và tự cuộn danh sách theo nó. */
export function useFollowPlayback(
  cues: readonly TranscriptCue[],
  mediaRef: RefObject<HTMLMediaElement | null>,
): PlaybackFollower {
  const [activeId, setActiveId] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const touchedAt = useRef(-LEAVE_ALONE_MS);

  useEffect(() => {
    const list = listRef.current;
    const note = (): void => void (touchedAt.current = performance.now());
    for (const type of USER_SCROLL_EVENTS) list?.addEventListener(type, note, { passive: true });
    return () => {
      for (const type of USER_SCROLL_EVENTS) list?.removeEventListener(type, note);
    };
  }, []);

  useEffect(() => {
    const isEditing = listRef.current?.contains(document.activeElement) && document.activeElement instanceof HTMLInputElement;
    const isReading = performance.now() - touchedAt.current < LEAVE_ALONE_MS;
    if (!activeId || isEditing || isReading || mediaRef.current?.paused !== false) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    listRef.current
      ?.querySelector(`[data-cue="${activeId}"]`)
      ?.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' });
  }, [activeId, mediaRef]);

  const syncTime = (seconds: number): void => {
    const active = cues.find((cue) => seconds >= cue.startSec && seconds < cue.endSec);
    setActiveId(active?.id ?? null);
  };
  return { listRef, activeId, syncTime };
}
