import { describe, expect, it, vi } from 'vitest';
import type { WorkerEvent } from '../../domain/tinyasr.types';
import type { ChromeLanguageModelSession } from '../gemini-nano-translator';
import type { TinyAsrWasmExports } from '../tinyasr-wasm.bridge';
import { TinyAsrWorkerController } from '../tinyasr-worker.controller';
import { TinyLidWasmBridge, type TinyLidWasmExports } from '../tinylid-wasm.bridge';
import {
  getChromeTranslatorApi,
  inspectTranslationState,
  OnDeviceTranslatorService,
  prepareTranslationPack,
  type ChromeTranslatorAvailability,
} from '../translator.service';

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
    const autoMock = createMockWasmWithLid({ status: 1, lang: 'en', prob: 0.88 });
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
    controller.handleCommand({ type: 'audio', samples: new Float32Array(35_200).fill(0.1) });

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
});

describe('engine/translator.service', () => {
  it('handles available/downloadable states, LRU cache, and destroy cleanup (TC-06)', async () => {
    const destroySpy = vi.fn();
    const translateSpy = vi.fn(async (input: string) => `VI:${input}`);
    let mockAvailability: ChromeTranslatorAvailability = 'downloadable';

    const mockScope = {
      Translator: {
        availability: vi.fn(async () => mockAvailability),
        create: vi.fn(async () => {
          mockAvailability = 'available';
          return { translate: translateSpy, destroy: destroySpy };
        }),
      },
    };

    expect(await inspectTranslationState('en', 'vi', { scope: mockScope })).toBe('needs_download');
    const service = new OnDeviceTranslatorService(mockScope);
    expect(await service.configure('en', 'vi')).toBe('needs_download');

    expect(await prepareTranslationPack('en', 'vi', { scope: mockScope })).toBe('ready');
    expect(destroySpy).toHaveBeenCalledTimes(1);

    expect(await service.configure('en', 'vi')).toBe('ready');
    expect(await service.translate('Hello')).toBe('VI:Hello');
    expect(await service.translate('Hello')).toBe('VI:Hello');
    expect(translateSpy).toHaveBeenCalledTimes(1);

    service.dispose();
    expect(destroySpy).toHaveBeenCalledTimes(2);
  });

  it('degrades gracefully when Translator API is missing or unavailable (TC-07)', async () => {
    expect(getChromeTranslatorApi({})).toBeNull();
    expect(await prepareTranslationPack('en', 'vi', { scope: {} })).toBe('unavailable');

    const unavailableScope = {
      Translator: {
        availability: vi.fn(async () => 'unavailable' as const),
        create: vi.fn(),
      },
    };
    const service = new OnDeviceTranslatorService(unavailableScope);
    expect(await service.configure('en', 'vi')).toBe('unavailable');
    expect(await service.translate('Hello')).toBe('');
  });

  it('prefers Chrome LanguageModel (Gemini Nano) with clone isolation and falls back to Translator on error', async () => {
    const cloneDestroySpy = vi.fn();
    const baseDestroySpy = vi.fn();
    const fallbackDestroySpy = vi.fn();
    let mode: 'ok' | 'clone_throw' | 'echo' = 'ok';

    const mockScope = {
      LanguageModel: {
        availability: vi.fn(async () => 'available' as const),
        create: vi.fn(async () => ({
          prompt: vi.fn(),
          destroy: baseDestroySpy,
          clone: vi.fn(async () => {
            if (mode === 'clone_throw') throw new Error('clone unsupported');
            return {
              prompt: vi.fn(async (input: string) =>
                mode === 'echo' ? input : `"AI:${input}"`,
              ),
              destroy: cloneDestroySpy,
            };
          }),
        })),
      },
      Translator: {
        availability: vi.fn(async () => 'available' as const),
        create: vi.fn(async () => ({
          translate: vi.fn(async (input: string) => `NMT:${input}`),
          destroy: fallbackDestroySpy,
        })),
      },
    };

    const service = new OnDeviceTranslatorService(mockScope);
    expect(await service.configure('en', 'vi', 'ai')).toBe('ready');
    expect(service.getActiveEngine()).toBe('nano');
    expect(mockScope.LanguageModel.availability).toHaveBeenCalledWith({
      expectedInputs: [{ type: 'text', languages: ['en'] }],
      expectedOutputs: [{ type: 'text', languages: ['en'] }],
    });
    expect(mockScope.LanguageModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        expectedInputs: [{ type: 'text', languages: ['en'] }],
        expectedOutputs: [{ type: 'text', languages: ['en'] }],
      }),
    );

    expect(await service.translate('Hello world')).toBe('AI:Hello world');
    expect(cloneDestroySpy).toHaveBeenCalledTimes(1);

    mode = 'clone_throw';
    expect(await service.translate('Second sentence')).toBe('NMT:Second sentence');

    mode = 'echo';
    expect(await service.translate('Third sentence')).toBe('NMT:Third sentence');
    expect(cloneDestroySpy).toHaveBeenCalledTimes(2);

    // Live switch to 'fast' immediately disposes Nano session and switches engine to Translator (TC-M5)
    expect(await service.configure('en', 'vi', 'fast')).toBe('ready');
    expect(service.getActiveEngine()).toBe('translator');
    expect(baseDestroySpy).toHaveBeenCalledTimes(1);
    expect(await service.translate('Fast line')).toBe('NMT:Fast line');

    service.dispose();
    expect(fallbackDestroySpy).toHaveBeenCalledTimes(2);
  });

  it('skips LanguageModel completely in fast mode and destroys late Nano sessions on race (TC-M2, TC-M3, TC-M4)', async () => {
    const nanoAvail = vi.fn(async () => 'available' as const);
    const deferred: { resolve: ((session: ChromeLanguageModelSession) => void) | null } = {
      resolve: null,
    };
    const lateNanoDestroy = vi.fn();
    const nanoCreate = vi.fn(
      () =>
        new Promise<ChromeLanguageModelSession>((resolve) => {
          deferred.resolve = resolve;
        }),
    );

    const mockScope = {
      LanguageModel: { availability: nanoAvail, create: nanoCreate },
      Translator: {
        availability: vi.fn(async () => 'available' as const),
        create: vi.fn(async () => ({
          translate: vi.fn(async (input: string) => `FAST:${input}`),
          destroy: vi.fn(),
        })),
      },
    };

    expect(await inspectTranslationState('en', 'vi', { mode: 'fast', scope: mockScope })).toBe('ready');
    expect(await prepareTranslationPack('en', 'vi', { mode: 'fast', scope: mockScope })).toBe('ready');
    expect(nanoAvail).not.toHaveBeenCalled();
    expect(nanoCreate).not.toHaveBeenCalled();

    const service = new OnDeviceTranslatorService(mockScope);
    expect(await service.configure('en', 'vi', 'fast')).toBe('ready');
    expect(service.getActiveEngine()).toBe('translator');
    expect(nanoCreate).not.toHaveBeenCalled();

    // Start slow 'ai' configure, then switch back to 'fast' before Nano finishes creating
    const pendingAi = service.configure('en', 'vi', 'ai');
    await Promise.resolve();
    expect(await service.configure('en', 'vi', 'fast')).toBe('ready');
    expect(service.getActiveEngine()).toBe('translator');

    deferred.resolve?.({ prompt: vi.fn(), destroy: lateNanoDestroy });
    await pendingAi;
    expect(lateNanoDestroy).toHaveBeenCalledTimes(1);
    expect(service.getActiveEngine()).toBe('translator');
    expect(await service.translate('Zero leak')).toBe('FAST:Zero leak');

    service.dispose();
  });

  it('bridges non-English pairs via English pivot (ja -> en -> vi) when direct pair is unavailable', async () => {
    const destroyA = vi.fn();
    const destroyB = vi.fn();
    const mockScope = {
      Translator: {
        availability: vi.fn(async (pair: { sourceLanguage: string; targetLanguage: string }) => {
          if (pair.sourceLanguage === 'ja' && pair.targetLanguage === 'vi') return 'unavailable' as const;
          return 'available' as const;
        }),
        create: vi.fn(async (pair: { sourceLanguage: string; targetLanguage: string }) => {
          if (pair.sourceLanguage === 'ja' && pair.targetLanguage === 'en') {
            return { translate: vi.fn(async () => 'Thank you very much.'), destroy: destroyA };
          }
          return { translate: vi.fn(async (en: string) => `VI(${en})`), destroy: destroyB };
        }),
      },
    };

    expect(await inspectTranslationState('ja', 'vi', { mode: 'fast', scope: mockScope })).toBe('ready');
    const service = new OnDeviceTranslatorService(mockScope);
    expect(await service.configure('ja', 'vi', 'fast')).toBe('ready');
    expect(service.getActiveEngine()).toBe('translator');
    expect(await service.translate('ありがとうございます。')).toBe('VI(Thank you very much.)');

    service.dispose();
    expect(destroyA).toHaveBeenCalledTimes(1);
    expect(destroyB).toHaveBeenCalledTimes(1);
  });

  it('attests Japanese source language to Chrome LanguageModel for ja -> vi AI translation', async () => {
    const nanoAvail = vi.fn(async () => 'available' as const);
    const nanoCreate = vi.fn(async () => ({
      prompt: vi.fn(async () => 'Cảm ơn anh Sato đã dành thời gian hôm nay.'),
      destroy: vi.fn(),
    }));
    const mockScope = {
      LanguageModel: { availability: nanoAvail, create: nanoCreate },
    };

    const service = new OnDeviceTranslatorService(mockScope);
    expect(await service.configure('ja', 'vi', 'ai')).toBe('ready');
    expect(service.getActiveEngine()).toBe('nano');
    expect(nanoAvail).toHaveBeenCalledWith({
      expectedInputs: [{ type: 'text', languages: ['ja'] }],
      expectedOutputs: [{ type: 'text', languages: ['en'] }],
    });
    expect(await service.translate('佐藤様、本日はありがとうございます。')).toBe(
      'Cảm ơn anh Sato đã dành thời gian hôm nay.',
    );
    service.dispose();
  });
});
