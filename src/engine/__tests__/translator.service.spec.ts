import { describe, expect, it, vi } from 'vitest';
import type { ChromeLanguageModelSession } from '../gemini-nano-translator';
import {
  canUseAiTranslation,
  getChromeTranslatorApi,
  inspectTranslationState,
  OnDeviceTranslatorService,
  prepareTranslationPack,
  type ChromeTranslatorAvailability,
} from '../translator.service';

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

  it('offers AI only when this device and language can use it', async () => {
    const withStatus = (status: string) => ({
      LanguageModel: { availability: vi.fn(async () => status), create: vi.fn() },
    });
    expect(await canUseAiTranslation('en', 'vi', withStatus('available'))).toBe(true);
    expect(await canUseAiTranslation(null, 'vi', withStatus('downloadable'))).toBe(true);
    expect(await canUseAiTranslation('en', 'vi', withStatus('unavailable'))).toBe(false);
    expect(await canUseAiTranslation('vi', 'en', withStatus('available'))).toBe(false);
    expect(await canUseAiTranslation('en', 'off', withStatus('available'))).toBe(false);
    expect(await canUseAiTranslation('en', 'vi', {})).toBe(false);
  });

  it('keeps AI mode when Chrome rejects the steadiest sampling value', async () => {
    const create = vi.fn(async (options: { topK?: number }) => {
      if (options.topK === 1) throw new RangeError('topK out of range');
      return { prompt: vi.fn(async () => 'Xin chào.'), destroy: vi.fn() };
    });
    const service = new OnDeviceTranslatorService({
      LanguageModel: { availability: vi.fn(async () => 'available' as const), create },
    });
    expect(await service.configure('en', 'vi', 'ai')).toBe('ready');
    expect(service.getActiveEngine()).toBe('nano');
    expect(create).toHaveBeenCalledTimes(2);
    expect(await service.translate('Hello.')).toBe('Xin chào.');
    service.dispose();
  });

  it('routes unsupported Nano source languages (zh-Hans) to Chrome Translator NMT and rejects bloated hallucinations', async () => {
    const nanoAvail = vi.fn(async () => 'available' as const);
    const bloatedReply = 'A'.repeat(220);
    const nanoCreate = vi.fn(async () => ({
      prompt: vi.fn(async () => bloatedReply),
      destroy: vi.fn(),
    }));
    const mockScope = {
      LanguageModel: { availability: nanoAvail, create: nanoCreate },
      Translator: {
        availability: vi.fn(async (pair: { sourceLanguage: string; targetLanguage: string }) => {
          if (pair.sourceLanguage === 'zh' && pair.targetLanguage === 'vi') {
            return 'unavailable' as const;
          }
          return 'available' as const;
        }),
        create: vi.fn(async (pair: { sourceLanguage: string; targetLanguage: string }) => {
          if (pair.sourceLanguage === 'zh' && pair.targetLanguage === 'en') {
            return { translate: vi.fn(async () => 'Hello everyone.'), destroy: vi.fn() };
          }
          return { translate: vi.fn(async (en: string) => `NMT(${en})`), destroy: vi.fn() };
        }),
      },
    };

    const zhService = new OnDeviceTranslatorService(mockScope);
    expect(await zhService.configure('zh-Hans', 'vi', 'ai')).toBe('ready');
    expect(zhService.getActiveEngine()).toBe('translator');
    expect(nanoCreate).not.toHaveBeenCalled();
    expect(await zhService.translate('大家好。')).toBe('NMT(Hello everyone.)');
    zhService.dispose();

    const enService = new OnDeviceTranslatorService(mockScope);
    expect(await enService.configure('en', 'vi', 'ai')).toBe('ready');
    expect(enService.getActiveEngine()).toBe('nano');
    expect(await enService.translate('Hi there')).toBe('NMT(Hi there)');
    expect(await enService.translateForHistory('History line')).toBe('NMT(History line)');
    enService.dispose();
  });
});
