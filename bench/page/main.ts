import { getLanguagePack, type TinyAsrLanguageCode } from '../../src/domain/tinyasr.types';
import { resolveTranslationPair } from '../../src/domain/translation-policy';
import {
  getChromeTranslatorApi,
  type ChromeTranslatorInstance,
} from '../../src/engine/chrome-translator.adapter';
import { loadLanguageModelBuffer, loadRuntimeBuffers } from '../../src/engine/asset-cache';
import type { BenchJob, BenchReply, HeardClip, PaceResult } from './protocol';

interface ClipSet {
  readonly lang: TinyAsrLanguageCode;
  /** Số mẫu âm thanh của từng câu, đúng thứ tự trong tệp. */
  readonly lengths: readonly number[];
}

const CLIPS_PER_JOB = 5;
let translator: ChromeTranslatorInstance | null = null;

function runJob(job: BenchJob): Promise<BenchReply> {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  return new Promise<BenchReply>((resolve, reject) => {
    worker.onmessage = (event: MessageEvent<BenchReply>) => {
      if (event.data.type === 'failed') reject(new Error(event.data.message));
      else resolve(event.data);
    };
    worker.onerror = (event) => reject(new Error(event.message));
    worker.postMessage(job);
  }).finally(() => worker.terminate());
}

async function loadSamples(lang: string, kind: 'clips' | 'pace'): Promise<Float32Array> {
  const response = await fetch(`/${kind}/${lang}.f32`);
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${kind}/${lang}`);
  return new Float32Array(await response.arrayBuffer());
}

/** Tải trước một lần để các worker không cùng tải một gói. */
async function warmUp(langs: readonly TinyAsrLanguageCode[]): Promise<void> {
  await loadRuntimeBuffers();
  for (const lang of langs) await loadLanguageModelBuffer(getLanguagePack(lang));
}

async function splitClips({ lang, lengths }: ClipSet): Promise<readonly Float32Array[]> {
  const all = await loadSamples(lang, 'clips');
  let offset = 0;
  return lengths.map((length) => {
    offset += length;
    return all.slice(offset - length, offset);
  });
}

async function recognize(
  sets: readonly ClipSet[],
  workers: number,
): Promise<Readonly<Record<string, readonly HeardClip[]>>> {
  await warmUp(sets.map((item) => item.lang));
  const results: Record<string, HeardClip[]> = {};
  const queue: (() => Promise<void>)[] = [];
  for (const set of sets) {
    const clips = await splitClips(set);
    const heard: HeardClip[] = [];
    results[set.lang] = heard;
    for (let first = 0; first < clips.length; first += CLIPS_PER_JOB) {
      queue.push(async () => {
        const part = clips.slice(first, first + CLIPS_PER_JOB);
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

Object.assign(window, { bench: { recognize, pace, prepareTranslator, translate } });
