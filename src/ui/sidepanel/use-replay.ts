import { useCallback, useEffect, useRef, useState } from 'react';
import { toPracticePlan, type PracticeEvent } from '../../domain/practice';
import type { TranscriptCue } from '../../domain/tinyasr.types';
import { PracticeClient } from './practice-client';

export interface ReplayState {
  readonly cue: TranscriptCue | null;
  /** Chỗ đang xem trước khi nghe lại; `null` khi chưa nối được tới video. */
  readonly resumeSec: number | null;
  readonly play: (cue: TranscriptCue) => void;
  readonly resume: () => void;
  readonly cancel: () => void;
}

/**
 * Nghe lại đúng một câu rồi dừng, và nhớ chỗ đang xem. TinySub ngưng nghe trong lúc đó nên câu cũ
 * không bị ghi thêm lần nữa. `onBlocked`: không phát được thì
 * chỉ báo lỗi, không tua: tua về câu cũ rồi xem tiếp là cả đoạn đó bị ghi lại.
 */
export function useReplay(tabId: number | null, onBlocked: () => void): ReplayState {
  const [cue, setCue] = useState<TranscriptCue | null>(null);
  const [resumeSec, setResumeSec] = useState<number | null>(null);
  const client = useRef<PracticeClient | null>(null);
  const blocked = useRef(onBlocked);
  useEffect(() => {
    blocked.current = onBlocked;
  }, [onBlocked]);

  const cancel = useCallback((): void => {
    client.current?.close();
    client.current = null;
    setCue(null);
    setResumeSec(null);
  }, []);

  // Chuyển sang video khác hoặc rời tab Trực tiếp thì trả video về chỗ cũ.
  useEffect(() => cancel, [tabId, cancel]);

  const handleEvent = useCallback((event: PracticeEvent): void => {
    if (event.type === 'ready') setResumeSec(event.resumeSec);
    if (event.type !== 'ended') return;
    cancel();
    if (event.reason === 'blocked') blocked.current();
  }, [cancel]);

  const play = useCallback((next: TranscriptCue): void => {
    if (tabId === null || !next.seekable) return;
    setCue(next);
    if (!client.current) {
      client.current = new PracticeClient(handleEvent);
      void client.current.open(tabId);
    }
    client.current.send({ type: 'play', plan: toPracticePlan(next, null) });
  }, [tabId, handleEvent]);

  const resume = useCallback((): void => client.current?.send({ type: 'resume' }), []);
  return { cue, resumeSec, play, resume, cancel };
}
