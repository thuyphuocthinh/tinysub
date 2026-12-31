import { describe, expect, it } from 'vitest';
import type { WorkerEvent } from '../../domain/tinyasr.types';
import type { TinyAsrFileWasmExports } from '../tinyasr-file.bridge';
import type { TinyAsrWasmExports } from '../tinyasr-wasm.bridge';
import { TinyAsrWorkerController } from '../tinyasr-worker.controller';
import type { TinyLidWasmExports } from '../tinylid-wasm.bridge';

interface MockFileWasmOptions {
  readonly failFileNew?: boolean;
  readonly lidSpeechOnWindow?: number;
  readonly lidLang?: string;
}

function createMockMemoryArena() {
  const memory = new WebAssembly.Memory({ initial: 32 });
  const allocations = new Map<number, number>();
  const encoder = new TextEncoder();
  let cursor = 1024;
  let stringCursor = 64;

  const alloc = (size: number): number => {
    const ptr = cursor;
    cursor = (cursor + Math.max(size, 1) + 16) & ~15;
    allocations.set(ptr, size);
    return ptr;
  };
  const dealloc = (ptr: number, size: number): void => {
    expect(allocations.get(ptr)).toBe(size);
    allocations.delete(ptr);
    if (allocations.size === 0) cursor = 1024;
  };
  const putCString = (text: string): number => {
    const encoded = encoder.encode(`${text}\0`);
    const ptr = stringCursor;
    stringCursor = (stringCursor + encoded.length + 16) & ~15;
    if (stringCursor > 960) stringCursor = 64;
    new Uint8Array(memory.buffer).set(encoded, ptr);
    return ptr;
  };
  return { memory, allocations, encoder, alloc, dealloc, putCString };
}

function createMockFileWasm(options?: MockFileWasmOptions) {
  const arena = createMockMemoryArena();
  const pushedChunks: number[] = [];
  const freedFiles: number[] = [];
  const nextQueue: string[] = [];
  let decodedPosSec = 0;
  let lidCalls = 0;

  const exportsObj: TinyAsrWasmExports & TinyAsrFileWasmExports & TinyLidWasmExports = {
    memory: arena.memory,
    tinyasr_alloc: arena.alloc,
    tinyasr_dealloc: arena.dealloc,
    tinyasr_clock: () => 1,
    tinyasr_load: () => 101,
    tinyasr_session_new: () => 202,
    tinyasr_session_push: () => 0,
    tinyasr_session_finish: () => 0,
    tinyasr_session_free: () => undefined,
    tinyasr_file_new: (_m, _l, _beam, errPtr) => {
      if (options?.failFileNew) {
        new Uint8Array(arena.memory.buffer).set(arena.encoder.encode('unsupported lang\0'), errPtr);
        return 0;
      }
      return 777;
    },
    tinyasr_file_push: (_f, _pcm, n) => {
      pushedChunks.push(n);
      decodedPosSec += n / 16_000;
      nextQueue.push(JSON.stringify([{ text: `chunk${pushedChunks.length}`, start: decodedPosSec - 1, end: decodedPosSec }]));
    },
    tinyasr_file_finish: () => {
      nextQueue.push(JSON.stringify([{ text: 'done.', start: decodedPosSec, end: decodedPosSec + 0.4 }]));
    },
    tinyasr_file_next: () => {
      const item = nextQueue.shift();
      return item ? arena.putCString(item) : 0;
    },
    tinyasr_file_position: () => decodedPosSec,
    tinyasr_file_free: (ptr) => freedFiles.push(ptr),
    tinylid_alloc: arena.alloc,
    tinylid_dealloc: arena.dealloc,
    tinylid_load: () => 303,
    tinylid_free: () => undefined,
    tinylid_set_vad: () => 0,
    tinylid_detect: (_m, _pcm, _n, _cand, langOutPtr, _langLen, probPtr) => {
      lidCalls++;
      if (options?.lidSpeechOnWindow === lidCalls) {
        const lang = options.lidLang ?? 'vi';
        new Uint8Array(arena.memory.buffer).set(arena.encoder.encode(`${lang}\0`), langOutPtr);
        new Float32Array(arena.memory.buffer, probPtr, 1)[0] = 0.94;
        return 1;
      }
      return 0;
    },
  };

  return { exportsObj, allocations: arena.allocations, pushedChunks, freedFiles, getLidCalls: () => lidCalls };
}

describe('engine/tinyasr-file.bridge & worker file mode', () => {
  it('chunks 16 kHz PCM, drains file_next before/after finish, frees handle, leaks 0 memory (TC-F5)', () => {
    const mock = createMockFileWasm();
    const events: WorkerEvent[] = [];
    const controller = new TinyAsrWorkerController(
      (ev) => events.push(ev),
      () => mock.exportsObj,
    );

    controller.handleCommand({ type: 'init', wasm: new ArrayBuffer(4), vad: new ArrayBuffer(4) });
    controller.handleCommand({ type: 'model', file: 'en-ru-uk.tzf', buffer: new ArrayBuffer(8) });
    controller.handleCommand({
      type: 'transcribe_file',
      file: 'en-ru-uk.tzf',
      lang: 'en',
      samples: new Float32Array(170_000),
    });

    expect(mock.pushedChunks).toEqual([80_000, 80_000, 10_000]);
    expect(mock.freedFiles).toEqual([777]);
    expect(mock.allocations.size).toBe(0);

    const wordEvents = events.filter((ev) => ev.type === 'file_words');
    expect(wordEvents).toHaveLength(4);
    expect(events[events.length - 1]).toMatchObject({ type: 'file_done', lang: 'en' });
  });

  it('emits clean error and frees all temp allocations when tinyasr_file_new fails (TC-F6)', () => {
    const mock = createMockFileWasm({ failFileNew: true });
    const events: WorkerEvent[] = [];
    const controller = new TinyAsrWorkerController(
      (ev) => events.push(ev),
      () => mock.exportsObj,
    );

    controller.handleCommand({ type: 'init', wasm: new ArrayBuffer(4), vad: new ArrayBuffer(4) });
    controller.handleCommand({ type: 'model', file: 'vi.tzf', buffer: new ArrayBuffer(8) });
    controller.handleCommand({
      type: 'transcribe_file',
      file: 'vi.tzf',
      lang: 'vi',
      samples: new Float32Array(16_000),
    });

    expect(events[events.length - 1]).toEqual({ type: 'error', message: 'unsupported lang' });
    expect(mock.freedFiles).toEqual([]);
    expect(mock.allocations.size).toBe(0);
  });

  it('probes multiple 10s windows to skip intro silence and falls back to en if silent (TC-F7)', () => {
    const mock = createMockFileWasm({ lidSpeechOnWindow: 2, lidLang: 'vi' });
    const events: WorkerEvent[] = [];
    const controller = new TinyAsrWorkerController(
      (ev) => events.push(ev),
      () => mock.exportsObj,
    );

    controller.handleCommand({ type: 'init', wasm: new ArrayBuffer(4), vad: new ArrayBuffer(4) });
    controller.handleCommand({ type: 'lid_model', buffer: new ArrayBuffer(4) });
    controller.handleCommand({
      type: 'detect_file_lang',
      samples: new Float32Array(320_000),
      candidates: 'en,vi',
    });

    expect(mock.getLidCalls()).toBe(2);
    expect(events[events.length - 1]).toMatchObject({ type: 'detected_lang', lang: 'vi' });
    expect(mock.allocations.size).toBe(0);

    const silentMock = createMockFileWasm();
    const silentEvents: WorkerEvent[] = [];
    const silentController = new TinyAsrWorkerController(
      (ev) => silentEvents.push(ev),
      () => silentMock.exportsObj,
    );
    silentController.handleCommand({ type: 'init', wasm: new ArrayBuffer(4), vad: new ArrayBuffer(4) });
    silentController.handleCommand({ type: 'lid_model', buffer: new ArrayBuffer(4) });
    silentController.handleCommand({
      type: 'detect_file_lang',
      samples: new Float32Array(640_000),
      candidates: 'en,vi',
    });
    expect(silentMock.getLidCalls()).toBe(4);
    expect(silentEvents[silentEvents.length - 1]).toEqual({
      type: 'detected_lang',
      lang: 'en',
      confidence: 0,
    });
  });
});
