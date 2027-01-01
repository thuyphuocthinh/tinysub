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
  /** Dòng này bắt đầu từ ký tự thứ mấy của cả bản dịch: lớn hơn 0 khi câu dài được chia trang. */
  readonly offset: number;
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
      sources.delete(output.trim());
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

/** App có thể hiện thiếu phần cuối hoặc chỉ hiện một trang, nên tìm bản dịch gần nhất chứa dòng đó. */
function findOrigin(sources: ReadonlyMap<string, string>, line: string): Pick<ShownTranslation, 'source' | 'offset'> {
  const exact = sources.get(line);
  if (exact !== undefined) return { source: exact, offset: 0 };
  const latestFirst = [...sources].reverse();
  const match = latestFirst.find(([output]) => output.startsWith(line)) ?? latestFirst.find(([output]) => output.includes(line));
  return match ? { source: match[1], offset: match[0].indexOf(line) } : { source: '', offset: 0 };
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
      shown.push({ at: (Date.now() - reply.startedAt) / 1_000, line, ...findOrigin(sources, line) });
    });
  });
  translator.dispose();
  // Thiếu lời gốc thì điểm bị chấm nhầm câu, nên dừng hẳn thay vì cho ra số sai.
  const orphan = shown.find(({ source }) => !source);
  if (orphan) throw new Error(`Không tìm được lời gốc của dòng dịch: ${orphan.line}`);
  return shown;
}
