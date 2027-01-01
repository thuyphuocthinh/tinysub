import { describe, expect, it } from 'vitest';
import type { TinyAsrWord, WorkerEvent } from '../../domain/tinyasr.types';
import { extractTinyAsrExports, type TinyAsrWasmExports } from '../tinyasr-wasm.bridge';
import { TinyAsrWorkerController } from '../tinyasr-worker.controller';

function createFakeWasm(options?: { failLoad?: boolean; commit?: TinyAsrWord }) {
  const memory = new WebAssembly.Memory({ initial: 2 });
  const bytes = new Uint8Array(memory.buffer);
  const encoder = new TextEncoder();
  const allocations = new Map<number, number>();
  const freedSessions: number[] = [];
  let cursor = 1024;

  const putString = (text: string): number => {
    const encoded = encoder.encode(`${text}\0`);
    const ptr = cursor;
    cursor = (cursor + encoded.length + 16) & ~15;
    bytes.set(encoded, ptr);
    return ptr;
  };

  const pushPtr = putString(
    JSON.stringify([{ type: 'partial', open: [{ text: 'Xin' }], tail: [{ text: 'chào' }] }]),
  );
  const finishPtr = putString(
    JSON.stringify([{ type: 'commit', words: options?.commit ? [options.commit] : [{ text: 'Xin' }, { text: 'chào.' }] }]),
  );

  const exports: TinyAsrWasmExports = {
    memory,
    tinyasr_alloc: (size) => {
      const ptr = cursor;
      cursor = (cursor + Math.max(size, 1) + 16) & ~15;
      allocations.set(ptr, size);
      return ptr;
    },
    tinyasr_dealloc: (ptr, size) => {
      expect(allocations.get(ptr)).toBe(size);
      allocations.delete(ptr);
    },
    tinyasr_clock: () => 1,
    tinyasr_load: (_m, _ml, _v, _vl, errPtr) => {
      if (options?.failLoad) {
        bytes.set(encoder.encode('bad model\0'), errPtr);
        return 0;
      }
      return 11;
    },
    tinyasr_session_new: () => 22,
    tinyasr_session_push: () => pushPtr,
    tinyasr_session_finish: () => finishPtr,
    tinyasr_session_free: (ptr) => {
      freedSessions.push(ptr);
    },
  };

  return { exports, allocations, freedSessions };
}

describe('engine/TinyAsrWasmBridge & WorkerController', () => {
  it('validates exported WASM memory and C-API symbols', () => {
    expect(() => extractTinyAsrExports({})).toThrow('missing exported linear memory');
    const memory = new WebAssembly.Memory({ initial: 1 });
    expect(() => extractTinyAsrExports({ memory })).toThrow('missing export "tinyasr_alloc"');
  });

  it('executes full lifecycle with zero leaked WASM allocations', () => {
    const fake = createFakeWasm();
    const events: WorkerEvent[] = [];
    const controller = new TinyAsrWorkerController(
      (ev) => events.push(ev),
      () => fake.exports,
    );

    controller.handleCommand({ type: 'init', wasm: new ArrayBuffer(8), vad: new ArrayBuffer(8) });
    controller.handleCommand({ type: 'model', file: 'vi.tzf', buffer: new ArrayBuffer(16) });
    controller.handleCommand({ type: 'start', file: 'vi.tzf', lang: 'vi', inputSampleRate: 48_000 });
    controller.handleCommand({ type: 'audio', samples: new Float32Array(2_400).fill(0.3), capturedAt: 1_000 });
    controller.handleCommand({ type: 'stop' });

    expect(events.map((ev) => ev.type)).toEqual([
      'ready',
      'loaded',
      'started',
      'events',
      'events',
      'events',
      'stopped',
    ]);
    expect(fake.allocations.size).toBe(0);
    expect(fake.freedSessions).toEqual([22]);
  });

  it('stamps when words were spoken, skipping audio that came before the model was ready', () => {
    const fake = createFakeWasm({ commit: { text: 'Hi.', start: 0.05, end: 0.1 } });
    const events: WorkerEvent[] = [];
    const controller = new TinyAsrWorkerController((ev) => events.push(ev), () => fake.exports);
    const hear = (capturedAt: number) =>
      controller.handleCommand({ type: 'audio', samples: new Float32Array(960), capturedAt });
    controller.handleCommand({ type: 'init', wasm: new ArrayBuffer(8), vad: new ArrayBuffer(8) });
    controller.handleCommand({ type: 'model', file: 'vi.tzf', buffer: new ArrayBuffer(16) });
    hear(10_000);
    controller.handleCommand({ type: 'start', file: 'vi.tzf', lang: 'vi', inputSampleRate: 16_000 });
    hear(50_000);
    hear(50_060);
    controller.handleCommand({ type: 'stop' });
    const commit = events.flatMap((ev) => (ev.type === 'events' ? ev.events : [])).at(-1);
    const spokenAt = commit?.type === 'commit' ? (commit.words[0]?.spokenEndAt ?? 0) : 0;
    expect(Math.abs(spokenAt - 50_040)).toBeLessThanOrEqual(40);
  });

  it('propagates WASM model errors while freeing temporary memory', () => {
    const fake = createFakeWasm({ failLoad: true });
    const events: WorkerEvent[] = [];
    const controller = new TinyAsrWorkerController(
      (ev) => events.push(ev),
      () => fake.exports,
    );

    controller.handleCommand({ type: 'init', wasm: new ArrayBuffer(8), vad: new ArrayBuffer(8) });
    controller.handleCommand({ type: 'model', file: 'vi.tzf', buffer: new ArrayBuffer(16) });

    expect(events[1]).toEqual({ type: 'error', message: 'bad model' });
    expect(fake.allocations.size).toBe(0);
  });
});
