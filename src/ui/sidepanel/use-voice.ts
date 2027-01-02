import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { TinyAsrLanguageCode } from '../../domain/tinyasr.types';
import { TakeRecognizer } from '../../engine/take-recognizer';
import { checkMicAccess, type MicProblem } from '../../engine/voice-recorder';
import { NO_VOICE, VoiceTake, type VoiceSnapshot } from './voice-take';

const MIC_PAGE = 'microphone.html';
/** Chrome thu hồi quyền dùng một lần ngay sau khi trang đóng, nên chờ một chút mới xem còn quyền không. */
const AFTER_CLOSE_MS = 500;

export interface VoiceState extends VoiceSnapshot {
  readonly toggleRecording: () => void;
  readonly togglePlayback: () => void;
  /** Bỏ trống khi chưa biết câu này nói tiếng gì. */
  readonly readBack: (() => void) | null;
}

interface VoiceLink {
  readonly state: VoiceState;
  readonly hush: () => void;
  /** Sang câu khác. */
  readonly reset: () => void;
  /** Thoát luyện. */
  readonly close: () => void;
}

/** Trang hỏi quyền đóng lại thì Chrome quay về tab đã mở nó, tức là tab đang xem phim. */
async function openMicPage(tabId: number | null): Promise<number | null> {
  const url = chrome.runtime.getURL(MIC_PAGE);
  try {
    const page = await chrome.tabs.create(tabId === null ? { url } : { url, openerTabId: tabId });
    return page.id ?? null;
  } catch (error: unknown) {
    console.warn('[TinySub sidepanel] Opening the microphone page without an opener:', error);
    return (await chrome.tabs.create({ url })).id ?? null;
  }
}

/** Trả về hàm chạy `onAllowed` ngay nếu đã có quyền, chưa có thì mở trang xin quyền rồi báo kết quả. */
function useMicAccess(
  tabId: number | null,
  onAnswer: (problem: MicProblem | null) => void,
): (onAllowed: () => void) => void {
  const page = useRef<number | null>(null);

  useEffect(() => {
    const handleClosed = (closedId: number): void => {
      if (closedId !== page.current) return;
      page.current = null;
      window.setTimeout(() => void checkMicAccess().then(onAnswer), AFTER_CLOSE_MS);
    };
    chrome.tabs.onRemoved.addListener(handleClosed);
    return () => chrome.tabs.onRemoved.removeListener(handleClosed);
  }, [onAnswer]);

  return useCallback((onAllowed: () => void): void => {
    void checkMicAccess().then(async (problem) => {
      if (!problem) onAllowed();
      else if (page.current !== null) await chrome.tabs.update(page.current, { active: true });
      else page.current = await openMicPage(tabId);
    });
  }, [tabId]);
}

/** `onBusy`: sắp thu hoặc phát giọng, video phải im. */
export function useVoice(
  tabId: number | null,
  lang: TinyAsrLanguageCode | null,
  onBusy: () => void,
): VoiceLink {
  const [snapshot, setSnapshot] = useState(NO_VOICE);
  const take = useRef<VoiceTake | null>(null);
  const recognizer = useRef<TakeRecognizer | null>(null);
  const { status } = snapshot;

  // Có quyền rồi cũng chỉ báo là sẵn sàng: người học bấm thì mới thu.
  const handleAnswer = useCallback(
    (problem: MicProblem | null): void => setSnapshot((current) => ({ ...current, notice: problem ?? 'ready' })),
    [],
  );
  const withMic = useMicAccess(tabId, handleAnswer);

  const reset = useCallback((): void => {
    take.current?.dispose();
    take.current = null;
    setSnapshot(NO_VOICE);
  }, []);
  const close = useCallback((): void => {
    recognizer.current?.close();
    recognizer.current = null;
    reset();
  }, [reset]);
  const hush = useCallback((): void => take.current?.hush(), []);

  const toggleRecording = useCallback((): void => {
    if (status === 'opening' || status === 'recording') {
      take.current?.finish();
      return;
    }
    withMic(() => {
      onBusy();
      take.current ??= new VoiceTake(setSnapshot);
      void take.current.record();
    });
  }, [status, withMic, onBusy]);

  const togglePlayback = useCallback((): void => {
    if (status === 'playing') {
      hush();
      return;
    }
    onBusy();
    take.current?.play();
  }, [status, hush, onBusy]);

  const state = useMemo(() => {
    const readBack = lang && ((): void => {
      recognizer.current ??= new TakeRecognizer();
      const { current } = recognizer;
      void take.current?.readBack((clip) => current.recognize(clip, lang));
    });
    return { ...snapshot, toggleRecording, togglePlayback, readBack };
  }, [snapshot, toggleRecording, togglePlayback, lang]);
  return { state, hush, reset, close };
}
