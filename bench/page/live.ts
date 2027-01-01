import type { TinyAsrLanguageCode } from '../../src/domain/tinyasr.types';
import { type ChromeTranslatorInstance, getChromeTranslatorApi } from '../../src/engine/chrome-translator.adapter';
import { LiveSubtitleTranslator } from '../../src/extension/live-translator';
import type { BenchReply } from './protocol';

export interface ShownTranslation {
  /** Giây kể từ lúc bắt đầu phát âm thanh. */
  readonly at: number;
  readonly line: string;
  /** Phần lời gốc đã sinh ra dòng này. */
  readonly source: string;
}

/** Ghi lại lời gốc của từng bản dịch: app chỉ báo ra dòng dịch nên phải nghe ở chỗ gọi bộ dịch. */
function recordTranslations(sources: Map<string, string>): () => void {
  const api = getChromeTranslatorApi();
  if (!api) throw new Error('Translator is not available');
  const original = api.create;
  const record = (instance: ChromeTranslatorInstance): ChromeTranslatorInstance => ({
    destroy: () => instance.destroy?.(),
    translate: async (input) => {
      const output = await instance.translate(input);
      sources.set(output.trim(), input);
      return output;
    },
  });
  Object.defineProperty(api, 'create', {
    configurable: true,
    value: async (pair: Parameters<typeof original>[0]) => record(await original.call(api, pair)),
  });
  return () => Object.defineProperty(api, 'create', { configurable: true, value: original });
}

/** Nghe và dịch cùng lúc bằng đúng bộ dịch trực tiếp của app, ghi lại từng dòng dịch hiện ra. */
export async function translateLive(
  lang: TinyAsrLanguageCode,
  listen: (onReply: (reply: BenchReply) => void) => Promise<unknown>,
): Promise<readonly ShownTranslation[]> {
  const sources = new Map<string, string>();
  const restore = recordTranslations(sources);
  const translator = new LiveSubtitleTranslator();
  try {
    const state = await translator.configure(lang, 'vi', 'fast');
    if (state !== 'ready') throw new Error(`Live translation is ${state}`);
  } finally {
    restore();
  }
  const shown: ShownTranslation[] = [];
  await listen((reply) => {
    if (reply.type !== 'transcript') return;
    translator.processTranscript(reply.transcript, (line) => {
      shown.push({ at: (Date.now() - reply.startedAt) / 1_000, line, source: sources.get(line) ?? '' });
    });
  });
  translator.dispose();
  return shown;
}
