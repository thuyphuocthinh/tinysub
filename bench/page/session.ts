import { extractCommittedChunks, mergeCommittedCue } from '../../src/domain/cue-builder';
import {
  getLanguagePack,
  TINYASR_TARGET_SAMPLE_RATE,
  type TinyAsrLanguageCode,
  type TinyAsrStreamEvent,
  type TranscriptCue,
  type WorkerEvent,
} from '../../src/domain/tinyasr.types';
import {
  applyStreamEvents,
  EMPTY_LIVE_TRANSCRIPT,
  joinWords,
  type LiveTranscriptState,
} from '../../src/domain/transcript.store';
import { loadLanguageModelBuffer, loadRuntimeBuffers } from '../../src/engine/asset-cache';
import { TinyAsrWorkerController } from '../../src/engine/tinyasr-worker.controller';
import type { HeardClip } from './protocol';

/** App gửi âm thanh thành từng đoạn 40 ms. */
export const CHUNK_SAMPLES = TINYASR_TARGET_SAMPLE_RATE / 25;
const CHUNK_MS = 40;
const MAX_TRAILING_SILENCE_SEC = 6;

type EventListener = (events: readonly TinyAsrStreamEvent[]) => void;

/** Bộ nhận diện trực tiếp của app, chạy ngoài tiện ích. */
export class BenchSession {
  private listener: EventListener | null = null;

  private constructor(
    private readonly controller: TinyAsrWorkerController,
    private readonly lang: TinyAsrLanguageCode,
  ) {}

  static async create(lang: TinyAsrLanguageCode): Promise<BenchSession> {
    const pack = getLanguagePack(lang);
    const [runtime, model] = await Promise.all([loadRuntimeBuffers(), loadLanguageModelBuffer(pack)]);
    const holder: { session: BenchSession | null } = { session: null };
    const controller = new TinyAsrWorkerController((event) => holder.session?.receive(event));
    const session = new BenchSession(controller, lang);
    holder.session = session;
    controller.handleCommand({ type: 'init', wasm: runtime.wasm, vad: runtime.vad });
    controller.handleCommand({ type: 'model', file: pack.file, buffer: model });
    return session;
  }

  start(listener: EventListener): void {
    this.listener = listener;
    const { file } = getLanguagePack(this.lang);
    this.controller.handleCommand({
      type: 'start',
      file,
      lang: this.lang,
      inputSampleRate: TINYASR_TARGET_SAMPLE_RATE,
    });
  }

  push(samples: Float32Array, capturedAt: number): void {
    this.controller.handleCommand({ type: 'audio', samples, capturedAt });
  }

  /** App bỏ qua mọi thứ tới sau lệnh dừng, nên phép đo cũng vậy. */
  stop(): void {
    this.listener = null;
    this.controller.handleCommand({ type: 'stop' });
  }

  private receive(event: WorkerEvent): void {
    if (event.type === 'error') throw new Error(event.message);
    if (event.type === 'events') this.listener?.(event.events);
  }
}

function isSettled(state: LiveTranscriptState): boolean {
  return state.committed.length > 0 && state.open.length === 0 && state.tail.length === 0;
}

/** Nghe một câu nhanh hết mức máy cho phép, rồi chờ trong im lặng tới khi câu được chốt. */
export function hearClip(
  session: BenchSession,
  lang: TinyAsrLanguageCode,
  samples: Float32Array,
): HeardClip {
  let state = EMPTY_LIVE_TRANSCRIPT;
  let cues: readonly TranscriptCue[] = [];
  let now = 1_000_000;
  session.start((events) => {
    state = applyStreamEvents(state, events);
    for (const { text, startAt, endAt } of extractCommittedChunks(events, lang, now)) {
      const timing = { startSec: startAt / 1_000, endSec: endAt / 1_000, seekable: true };
      cues = mergeCommittedCue(cues, { text, ...timing, createdAt: now });
    }
  });
  const push = (chunk: Float32Array): void => {
    now += CHUNK_MS;
    session.push(chunk, now);
  };
  for (let at = 0; at < samples.length; at += CHUNK_SAMPLES) push(samples.slice(at, at + CHUNK_SAMPLES));
  const maxSilentChunks = (MAX_TRAILING_SILENCE_SEC * 1_000) / CHUNK_MS;
  for (let i = 0; i < maxSilentChunks && !isSettled(state); i += 1) push(new Float32Array(CHUNK_SAMPLES));
  session.stop();
  return { text: joinWords(state.committed), cues: cues.map((cue) => cue.text) };
}
