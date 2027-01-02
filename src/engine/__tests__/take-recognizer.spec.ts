import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkerCommand, WorkerEvent } from '../../domain/tinyasr.types';
import type { VoiceClip } from '../../domain/voice-clip';
import { TakeRecognizer } from '../take-recognizer';

vi.mock('../asset-cache', () => ({
  loadRuntimeBuffers: async () => ({ wasm: new ArrayBuffer(1), vad: new ArrayBuffer(1) }),
  loadLanguageModelBuffer: async () => new ArrayBuffer(1),
}));

const workers: FakeWorker[] = [];
const clip: VoiceClip = { samples: new Float32Array(32_000).fill(0.1), sampleRate: 16_000, startSec: 0, durationSec: 2, gain: 1 };

class FakeWorker extends EventTarget {
  readonly commands: string[] = [];
  broken = false;
  terminate = vi.fn();

  constructor() {
    super();
    workers.push(this);
  }

  postMessage(command: WorkerCommand): void {
    this.commands.push(command.type);
    queueMicrotask(() => this.answer(command).forEach((data) => this.dispatchEvent(new MessageEvent('message', { data }))));
  }

  private answer(command: WorkerCommand): readonly WorkerEvent[] {
    if (command.type === 'init') return [{ type: 'ready' }];
    if (command.type === 'model') return [{ type: 'loaded', file: command.file }];
    if (this.broken) return [{ type: 'error', message: 'broken' }];
    const words = [{ text: 'hello' }, { text: 'there' }];
    return [
      { type: 'file_words', words, progress: 1, positionSec: 1 },
      { type: 'file_done', lang: 'en', durationSec: 1, elapsedSec: 1 },
    ];
  }
}

describe('engine/take-recognizer', () => {
  beforeEach(() => {
    workers.length = 0;
    vi.stubGlobal('Worker', FakeWorker);
    vi.stubGlobal('chrome', { runtime: { getURL: (file: string) => file } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('prepares once, then reads every take with the same recogniser', async () => {
    const recognizer = new TakeRecognizer();
    expect(await recognizer.recognize(clip, 'en')).toBe('hello there');
    expect(await recognizer.recognize(clip, 'en')).toBe('hello there');
    expect(workers.map((worker) => worker.commands)).toEqual([['init', 'model', 'transcribe_file', 'transcribe_file']]);
    recognizer.close();
    expect(workers[0]?.terminate).toHaveBeenCalledOnce();
  });

  it('starts over for another language or after a failure', async () => {
    const recognizer = new TakeRecognizer();
    await recognizer.recognize(clip, 'en');
    await recognizer.recognize(clip, 'ja');
    expect(workers[0]?.terminate).toHaveBeenCalledOnce();
    const second = workers[1];
    if (second) second.broken = true;
    await expect(recognizer.recognize(clip, 'ja')).rejects.toThrow('broken');
    expect(await recognizer.recognize(clip, 'ja')).toBe('hello there');
    expect(workers).toHaveLength(3);
  });
});
