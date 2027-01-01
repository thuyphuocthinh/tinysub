import { getLanguagePack, type TinyAsrLanguageCode } from '../../src/domain/tinyasr.types';
import { resolveTranslationPair } from '../../src/domain/translation-policy';
import {
  getChromeTranslatorApi,
  type ChromeTranslatorInstance,
} from '../../src/engine/chrome-translator.adapter';
import { GeminiNanoTranslator, getChromeLanguageModelApi } from '../../src/engine/gemini-nano-translator';
import { loadLanguageModelBuffer, loadRuntimeBuffers } from '../../src/engine/asset-cache';
import { type ShownTranslation, translateLive } from './live';
import type { BenchJob, BenchReply, HeardClip, PaceResult } from './protocol';

interface ClipSet {
  /** Tên tệp âm thanh, cũng là tên của kết quả. */
  readonly key: string;
  readonly lang: TinyAsrLanguageCode;
  /** Số mẫu âm thanh của từng câu, đúng thứ tự trong tệp. */
  readonly lengths: readonly number[];
}

/** Mỗi lần giao chừng này âm thanh: đoạn dài thì giao từng đoạn để các worker cùng bận. */
const SAMPLES_PER_JOB = 16_000 * 50;
const ai = new GeminiNanoTranslator();
let translator: ChromeTranslatorInstance | null = null;

function runJob(job: BenchJob, onProgress?: (reply: BenchReply) => void): Promise<BenchReply> {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  return new Promise<BenchReply>((resolve, reject) => {
    worker.onmessage = (event: MessageEvent<BenchReply>) => {
      if (event.data.type === 'transcript') onProgress?.(event.data);
      else if (event.data.type === 'failed') reject(new Error(event.data.message));
      else resolve(event.data);
    };
    worker.onerror = (event) => reject(new Error(event.message));
    worker.postMessage(job);
  }).finally(() => worker.terminate());
}

async function loadSamples(key: string, kind: 'clips' | 'pace' | 'live'): Promise<Float32Array> {
  const response = await fetch(`/${kind}/${key}.f32`);
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${kind}/${key}`);
  return new Float32Array(await response.arrayBuffer());
}

/** Tải trước một lần để các worker không cùng tải một gói. */
async function warmUp(langs: readonly TinyAsrLanguageCode[]): Promise<void> {
  await loadRuntimeBuffers();
  for (const lang of langs) await loadLanguageModelBuffer(getLanguagePack(lang));
}

async function splitClips({ key, lengths }: ClipSet): Promise<readonly Float32Array[]> {
  const all = await loadSamples(key, 'clips');
  let offset = 0;
  return lengths.map((length) => {
    offset += length;
    return all.slice(offset - length, offset);
  });
}

function splitJobs(
  clips: readonly Float32Array[],
): readonly { readonly first: number; readonly part: readonly Float32Array[] }[] {
  const jobs: { first: number; part: Float32Array[] }[] = [];
  let size = 0;
  clips.forEach((clip, i) => {
    const current = jobs.at(-1);
    if (current && size + clip.length <= SAMPLES_PER_JOB) {
      current.part.push(clip);
      size += clip.length;
      return;
    }
    jobs.push({ first: i, part: [clip] });
    size = clip.length;
  });
  return jobs;
}

async function recognize(
  sets: readonly ClipSet[],
  workers: number,
): Promise<Readonly<Record<string, readonly HeardClip[]>>> {
  await warmUp([...new Set(sets.map((item) => item.lang))]);
  const results: Record<string, HeardClip[]> = {};
  const queue: (() => Promise<void>)[] = [];
  for (const set of sets) {
    const clips = await splitClips(set);
    const heard: HeardClip[] = [];
    results[set.key] = heard;
    for (const { first, part } of splitJobs(clips)) {
      queue.push(async () => {
        const reply = await runJob({ type: 'recognize', lang: set.lang, clips: part });
        if (reply.type === 'recognized') reply.clips.forEach((clip, i) => (heard[first + i] = clip));
      });
    }
  }
  const drain = async (): Promise<void> => {
    for (let next = queue.shift(); next; next = queue.shift()) await next();
  };
  await Promise.all(Array.from({ length: workers }, drain));
  return results;
}

async function pace(
  langs: readonly TinyAsrLanguageCode[],
): Promise<Readonly<Record<string, PaceResult>>> {
  await warmUp(langs);
  const results: Record<string, PaceResult> = {};
  // Từng thứ tiếng một: chạy song song thì hai bộ nhận diện giành máy của nhau và số đo bị trễ thêm.
  for (const lang of langs) {
    const reply = await runJob({ type: 'pace', lang, samples: await loadSamples(lang, 'pace') });
    if (reply.type === 'paced') results[lang] = reply.result;
  }
  return results;
}

/** Các thứ tiếng chạy cùng lúc cho nhanh: mỗi bộ nhận diện chỉ dùng một nhân của máy. */
async function live(
  langs: readonly TinyAsrLanguageCode[],
): Promise<Readonly<Record<string, readonly ShownTranslation[]>>> {
  await warmUp(langs);
  const entries = await Promise.all(
    langs.map(async (lang) => {
      const samples = await loadSamples(lang, 'live');
      const shown = await translateLive(lang, (onReply) => runJob({ type: 'live', lang, samples }, onReply));
      return [lang, shown] as const;
    }),
  );
  return Object.fromEntries(entries);
}

/** Mỗi lần chỉ xin một gói: Chrome chỉ cho tải một gói cho mỗi lần bấm. */
async function prepareTranslator(
  source: TinyAsrLanguageCode,
  target: TinyAsrLanguageCode,
): Promise<boolean> {
  const api = getChromeTranslatorApi();
  const pair = resolveTranslationPair(source, target);
  if (!api || !pair) return false;
  translator?.destroy?.();
  translator = await api.create(pair);
  return true;
}

async function translate(texts: readonly string[]): Promise<readonly string[]> {
  if (!translator) throw new Error('Translator is not ready');
  const results: string[] = [];
  for (const text of texts) results.push((await translator.translate(text)).trim());
  return results;
}

interface AiTranslation {
  /** Rỗng khi AI trả lời quá chậm hoặc trả lời hỏng: lúc đó app dùng bản dịch Nhanh. */
  readonly text: string;
  readonly ms: number;
}

/** Tải AI của Chrome nếu chưa có; phải gọi như vừa có người bấm. */
async function downloadAi(): Promise<boolean> {
  const api = getChromeLanguageModelApi();
  if (!api || (await api.availability()) === 'unavailable') return false;
  const session = await api.create();
  session.destroy?.();
  return true;
}

/** Dùng thẳng lớp dịch AI của app, kể cả với ngôn ngữ mà app chưa mở cho người dùng. */
async function translateWithAi(
  source: TinyAsrLanguageCode,
  texts: readonly string[],
): Promise<readonly AiTranslation[]> {
  const state = await ai.configure(source, 'vi');
  if (state !== 'ready') throw new Error(`AI translation is ${state}`);
  const results: AiTranslation[] = [];
  for (const text of texts) {
    const startedAt = performance.now();
    const translated = await ai.translate(text);
    results.push({ text: translated, ms: performance.now() - startedAt });
  }
  return results;
}

Object.assign(window, { bench: { recognize, pace, live, prepareTranslator, translate, downloadAi, translateWithAi } });
