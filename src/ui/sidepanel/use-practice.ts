import { useCallback, useEffect, useRef, useState } from 'react';
import {
  findNeighbours,
  listPracticeSpans,
  toPracticePlan,
  type CueNeighbours,
  type PracticeCommand,
  type PracticeEvent,
  type PracticeRate,
  type PracticeSpan,
} from '../../domain/practice';
import type { TinyAsrLanguageCode, TranscriptCue } from '../../domain/tinyasr.types';
import { PracticeClient } from './practice-client';
import { useVoice, type VoiceState } from './use-voice';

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
  readonly linePlaying: boolean;
  readonly rate: PracticeRate;
  readonly unavailable: boolean;
  readonly voice: VoiceState;
  readonly start: (cue: TranscriptCue) => void;
  readonly toggleLine: () => void;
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

interface PracticeLink {
  readonly linePlaying: boolean;
  readonly unavailable: boolean;
  readonly send: (command: PracticeCommand) => void;
  readonly connect: (tabId: number) => void;
  readonly disconnect: () => void;
  readonly dismiss: () => void;
}

/** Kết nối tới video. `onEnded`: người xem tự điều khiển video, hoặc trang không cho phát. */
function usePracticeLink(onEnded: () => void): PracticeLink {
  const [linePlaying, setLinePlaying] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const client = useRef<PracticeClient | null>(null);
  const send = useCallback((command: PracticeCommand): void => client.current?.send(command), []);
  const dismiss = useCallback((): void => setUnavailable(false), []);

  const disconnect = useCallback((): void => {
    client.current?.close();
    client.current = null;
    setLinePlaying(false);
  }, []);

  const handleEvent = useCallback((event: PracticeEvent): void => {
    if (event.type === 'phase') {
      setLinePlaying(event.phase === 'line');
    } else if (event.type === 'ended') {
      setUnavailable(event.reason === 'blocked');
      onEnded();
    }
  }, [onEnded]);

  const connect = useCallback((tabId: number): void => {
    setUnavailable(false);
    if (client.current) return;
    client.current = new PracticeClient(handleEvent);
    void client.current.open(tabId);
  }, [handleEvent]);

  return { linePlaying, unavailable, send, connect, disconnect, dismiss };
}

export function usePractice(
  tabId: number | null,
  lang: TinyAsrLanguageCode | null,
  cues: readonly TranscriptCue[],
): PracticeState {
  const [target, setTarget] = useState<PracticeTarget | null>(null);
  const [rate, setRate] = useState<PracticeRate>(1);
  const endTarget = useCallback((): void => setTarget(null), []);
  const { linePlaying, unavailable, send, connect, disconnect, dismiss } = usePracticeLink(endTarget);
  const silenceLine = useCallback((): void => send({ type: 'stop' }), [send]);
  const { state: voice, hush, reset, close } = useVoice(tabId, lang, silenceLine);

  // Chuyển sang video khác hoặc rời tab Trực tiếp thì thôi luyện.
  useEffect(() => endTarget, [tabId, endTarget]);
  const practising = target !== null;
  useEffect(() => {
    if (!practising) return undefined;
    return () => {
      disconnect();
      close();
    };
  }, [practising, disconnect, close]);

  const moveTo = (next: PracticeTarget): void => {
    silenceLine();
    reset();
    setTarget(next);
  };

  return {
    target,
    neighbours: target ? findNeighbours(cues, target.cue) : NO_NEIGHBOURS,
    linePlaying,
    rate,
    unavailable,
    voice,
    start: (cue) => {
      if (tabId === null || !cue.seekable) return;
      connect(tabId);
      moveTo(toTarget(cue));
    },
    toggleLine: () => {
      if (!target) return;
      hush();
      const span = target.spans[target.part] ?? target.cue;
      if (linePlaying) silenceLine();
      else send({ type: 'play', plan: toPracticePlan(span, rate) });
    },
    selectPart: (part) => target && moveTo({ ...target, part }),
    setRate: (next) => {
      setRate(next);
      send({ type: 'rate', rate: next });
    },
    leave: endTarget,
    dismiss,
  };
}
