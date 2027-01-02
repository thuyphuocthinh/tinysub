import { useCallback, useEffect, useRef, useState } from 'react';
import {
  findNeighbours,
  listPracticeSpans,
  toPracticePlan,
  type CueNeighbours,
  type PracticeEvent,
  type PracticePhase,
  type PracticeRate,
  type PracticeSpan,
} from '../../domain/practice';
import type { TranscriptCue } from '../../domain/tinyasr.types';
import { PracticeClient } from './practice-client';

/** Chọn luyện cả câu thay vì một đoạn. */
export const WHOLE_LINE = -1;

interface PracticeTarget {
  /** Bản sao của câu: lịch sử có đổi thì câu đang luyện vẫn giữ nguyên. */
  readonly cue: TranscriptCue;
  readonly spans: readonly PracticeSpan[];
  readonly part: number;
}

export interface PracticeState {
  readonly target: PracticeTarget | null;
  readonly neighbours: CueNeighbours;
  readonly phase: PracticePhase;
  readonly rate: PracticeRate;
  readonly unavailable: boolean;
  readonly start: (cue: TranscriptCue) => void;
  readonly selectPart: (part: number) => void;
  readonly setRate: (rate: PracticeRate) => void;
  readonly leave: () => void;
  readonly dismiss: () => void;
}

const NO_NEIGHBOURS: CueNeighbours = { previous: null, next: null };

/** Câu dài thì bắt đầu từ đoạn đầu, vì nói theo cả câu một hơi rất khó. */
function toTarget(cue: TranscriptCue): PracticeTarget {
  const spans = listPracticeSpans(cue);
  return { cue, spans, part: spans.length > 1 ? 0 : WHOLE_LINE };
}

export function usePractice(tabId: number | null, cues: readonly TranscriptCue[]): PracticeState {
  const [target, setTarget] = useState<PracticeTarget | null>(null);
  const [phase, setPhase] = useState<PracticePhase>('listen');
  const [rate, setRate] = useState<PracticeRate>(1);
  const [unavailable, setUnavailable] = useState(false);
  const client = useRef<PracticeClient | null>(null);

  const leave = useCallback((): void => {
    client.current?.close();
    client.current = null;
    setTarget(null);
  }, []);

  const handleEvent = useCallback(
    (event: PracticeEvent): void => {
      if (event.type === 'phase') {
        setPhase(event.phase);
        return;
      }
      setUnavailable(event.reason === 'blocked');
      leave();
    },
    [leave],
  );

  const start = useCallback(
    (cue: TranscriptCue): void => {
      if (tabId === null || !cue.seekable) return;
      setUnavailable(false);
      setPhase('listen');
      setTarget(toTarget(cue));
      if (client.current) return;
      client.current = new PracticeClient(handleEvent);
      void client.current.open(tabId);
    },
    [tabId, handleEvent],
  );

  useEffect(() => {
    if (!target) return;
    const span = target.spans[target.part] ?? target.cue;
    client.current?.play(toPracticePlan(span, rate));
  }, [target, rate]);

  // Chuyển sang video khác hoặc rời tab Trực tiếp thì thôi luyện.
  useEffect(() => leave, [tabId, leave]);

  return {
    target,
    neighbours: target ? findNeighbours(cues, target.cue) : NO_NEIGHBOURS,
    phase,
    rate,
    unavailable,
    start,
    selectPart: (part) => setTarget((current) => current && { ...current, part }),
    setRate,
    leave,
    dismiss: () => setUnavailable(false),
  };
}
