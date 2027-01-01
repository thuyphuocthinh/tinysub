import { describe, expect, it } from 'vitest';
import type { WorkerEvent } from '../../domain/tinyasr.types';
import { LidAudioBuffer } from '../lid-audio-buffer';
import type { TinyAsrWasmExports } from '../tinyasr-wasm.bridge';
import { TinyAsrWorkerController } from '../tinyasr-worker.controller';
import { TinyLidWasmBridge, type TinyLidWasmExports } from '../tinylid-wasm.bridge';

function createMockWasmWithLid(detectOutcome: { status: number; lang: string; prob: number }) {
  const memory = new WebAssembly.Memory({ initial: 4 });
  const allocations = new Map<number, number>();
  let nextPtr = 64;
  const encoder = new TextEncoder();
  const pushedSamples: number[] = [];

  const alloc = (len: number): number => {
    const ptr = nextPtr;
    nextPtr += Math.max(16, Math.ceil(len / 16) * 16);
    allocations.set(ptr, len);
    return ptr;
  };
  const dealloc = (ptr: number): void => {
    allocations.delete(ptr);
  };

  const exportsObj: TinyAsrWasmExports & TinyLidWasmExports = {
    memory,
    tinyasr_alloc: alloc,
    tinyasr_dealloc: dealloc,
    tinyasr_clock: () => 1,
    tinyasr_load: () => 101,
    tinyasr_session_new: () => 202,
    tinyasr_session_push: (_s, _p, n) => {
      pushedSamples.push(n);
      const bytes = encoder.encode('[{"type":"commit","words":[{"text":"hello"}]}]\0');
      const ptr = alloc(bytes.length);
      new Uint8Array(memory.buffer).set(bytes, ptr);
      allocations.delete(ptr);
      return ptr;
    },
    tinyasr_session_finish: () => 0,
    tinyasr_session_free: () => undefined,
    tinylid_alloc: alloc,
    tinylid_dealloc: dealloc,
    tinylid_load: () => 303,
    tinylid_free: () => undefined,
    tinylid_set_vad: () => 0,
    tinylid_detect: (_m, _pcm, _n, _cand, langOutPtr, _langLen, probPtr) => {
      if (detectOutcome.status === 1) {
        const encoded = encoder.encode(`${detectOutcome.lang}\0`);
        new Uint8Array(memory.buffer).set(encoded, langOutPtr);
        new Float32Array(memory.buffer, probPtr, 1)[0] = detectOutcome.prob;
      }
      return detectOutcome.status;
    },
  };

  return { exportsObj, allocations, pushedSamples };
}

describe('engine/tinylid-wasm.bridge & worker auto-detect', () => {
  it('loads VAD, detects spoken language cleanly, and leaks zero WASM memory (TC-04)', () => {
    const { exportsObj, allocations } = createMockWasmWithLid({
      status: 1,
      lang: 'vi',
      prob: 0.91,
    });
    const bridge = new TinyLidWasmBridge(exportsObj);
    bridge.load(new Uint8Array([1, 2, 3]).buffer, new Uint8Array([4, 5]));
    expect(bridge.isLoaded()).toBe(true);

    const detected = bridge.detect(new Float32Array(1_600).fill(0.2), 'en,vi,ja');
    expect(detected?.lang).toBe('vi');
    expect(detected?.confidence).toBeCloseTo(0.91, 2);
    expect(allocations.size).toBe(0);
    bridge.free();
    expect(bridge.isLoaded()).toBe(false);
  });

  it('returns null on silence, throws safely on error, and replays buffered audio on start (TC-05)', () => {
    const silent = createMockWasmWithLid({ status: 0, lang: '', prob: 0 });
    const silentBridge = new TinyLidWasmBridge(silent.exportsObj);
    silentBridge.load(new Uint8Array([1]).buffer, new Uint8Array([2]));
    expect(silentBridge.detect(new Float32Array(1_600), 'en,vi')).toBeNull();
    expect(silent.allocations.size).toBe(0);

    const failing = createMockWasmWithLid({ status: -1, lang: '', prob: 0 });
    const failBridge = new TinyLidWasmBridge(failing.exportsObj);
    failBridge.load(new Uint8Array([1]).buffer, new Uint8Array([2]));
    expect(() => failBridge.detect(new Float32Array(1_600), 'en,vi')).toThrow(
      'TinyLID detection failed',
    );
    expect(failing.allocations.size).toBe(0);

    const events: WorkerEvent[] = [];
    const autoMock = createMockWasmWithLid({ status: 1, lang: 'en', prob: 0.93 });
    const controller = new TinyAsrWorkerController(
      (ev) => events.push(ev),
      () => autoMock.exportsObj,
    );
    controller.handleCommand({ type: 'init', wasm: new ArrayBuffer(4), vad: new ArrayBuffer(4) });
    controller.handleCommand({ type: 'lid_model', buffer: new ArrayBuffer(4) });
    controller.handleCommand({
      type: 'detect_start',
      inputSampleRate: 16_000,
      candidates: 'en,vi',
    });
    controller.handleCommand({ type: 'audio', samples: new Float32Array(35_200).fill(0.1), capturedAt: 1_000 });

    expect(events.some((ev) => ev.type === 'detected_lang' && ev.lang === 'en')).toBe(true);

    controller.handleCommand({ type: 'model', file: 'en-ru-uk.tzf', buffer: new ArrayBuffer(8) });
    controller.handleCommand({
      type: 'start',
      file: 'en-ru-uk.tzf',
      lang: 'en',
      inputSampleRate: 16_000,
      replayBuffered: true,
    });
    expect(autoMock.pushedSamples.length).toBeGreaterThan(0);
  });

  it('requires higher confidence at 2s and relaxes progressively as more speech arrives', () => {
    const buffer = new LidAudioBuffer('en,vi,ja,zh');
    buffer.push(new Float32Array(32_000), 0); // 2s
    expect(buffer.shouldProbe()).toBe(true);
    expect(buffer.isConfidentEnough(0.88)).toBe(false);
    expect(buffer.isConfidentEnough(0.92)).toBe(true);

    buffer.push(new Float32Array(32_000), 0); // 4s
    expect(buffer.isConfidentEnough(0.55)).toBe(false);
    expect(buffer.isConfidentEnough(0.62)).toBe(true);

    buffer.push(new Float32Array(32_000), 0); // 6s
    expect(buffer.isConfidentEnough(0.42)).toBe(true);
  });
});
