/**
 * Đo chất lượng của TinySub trên bộ câu cố định. Cách dùng: xem bench/README.md.
 *   pnpm bench                          đo mọi mục trừ bản dịch AI và lưu kết quả của phiên bản hiện tại
 *   pnpm bench latency timing           chỉ đo vài mục
 *   pnpm bench translation-ai           đo thêm bản dịch AI (lần đầu tải vài GB nên không nằm trong lần đo mặc định)
 *   pnpm bench recognition --clips=5    thử nhanh, không lưu kết quả
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { build } from 'vite';
import { withChrome } from './lib/chrome.mjs';
import { LANGUAGES, loadClips, loadParallelTexts } from './lib/fleurs.mjs';
import { print } from './lib/log.mjs';
import { percentile, round } from './lib/metrics.mjs';
import { printReport, readPrevious, saveResults } from './lib/report.mjs';
import { withServer } from './lib/server.mjs';
import { joinClips, SAMPLE_RATE } from './lib/wav.mjs';
import { measureLatency, measureRecognition, measureTranslation } from './tasks/recognition.mjs';
import { createRealisticTasks } from './tasks/realistic.mjs';
import { measureTiming } from './tasks/timing.mjs';
import { measureAiTranslation } from './tasks/translation-ai.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE_DIR = path.join(ROOT, '.bench-cache');
const RESULTS_DIR = path.join(ROOT, 'bench/results');
const TASK_LABELS = {
  recognition: 'Nghe',
  latency: 'Độ trễ',
  timing: 'Mốc thời gian',
  translation: 'Bản dịch',
  video: 'Video thật',
  'hard-audio': 'Âm thanh khó',
  'live-translation': 'Bản dịch lúc đang phát',
  'translation-ai': 'Bản dịch AI',
};
const TASKS = Object.keys(TASK_LABELS);
/** Bản dịch AI phải gọi đích danh vì cần tải thêm vài GB. */
const DEFAULT_TASKS = TASKS.filter((name) => name !== 'translation-ai');
const DEFAULT_CLIPS = 20;
const TRANSLATION_SENTENCES = 100;
const PACE_LANGUAGES = ['vi', 'en'];
/** Các mục chỉ cần câu tiếng Việt và tiếng Anh; mục khác cần đủ mọi thứ tiếng. */
const PACE_ONLY_TASKS = ['latency', 'timing', 'video', 'translation-ai'];
const PACE_SECONDS = 30;
const PACE_GAP_SEC = 0.35;

function readOptions() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { clips: { type: 'string', default: String(DEFAULT_CLIPS) } },
  });
  const unknown = positionals.filter((name) => !TASKS.includes(name));
  const clips = Number(values.clips);
  if (unknown.length > 0) throw new Error(`Không có mục "${unknown[0]}". Chọn trong: ${TASKS.join(', ')}`);
  if (!Number.isInteger(clips) || clips < 1) throw new Error('--clips phải là số nguyên dương');
  return { tasks: positionals.length > 0 ? positionals : DEFAULT_TASKS, clips };
}

async function timed(label, task) {
  const startedAt = Date.now();
  print(`▶ ${label}`);
  const result = await task();
  print(`✔ ${label} (${Math.round((Date.now() - startedAt) / 1_000)} giây)`);
  return result;
}

function buildPage(outDir) {
  return build({
    root: path.join(ROOT, 'bench/page'),
    configFile: false,
    logLevel: 'warn',
    worker: { format: 'es' },
    build: { outDir, emptyOutDir: true, target: 'es2022' },
  });
}

function buildExtension() {
  const { status, stderr } = spawnSync(process.execPath, ['scripts/build.mjs'], { cwd: ROOT, encoding: 'utf8' });
  if (status !== 0) throw new Error(`Build lỗi:\n${stderr}`);
}

const toBuffer = (samples) => Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength);

/** Mỗi loại âm thanh là một tệp trong bộ nhớ của máy chủ nội bộ. */
function createAudioFiles(clipsByLang) {
  const files = new Map();
  for (const [lang, clips] of Object.entries(clipsByLang)) {
    files.set(`/clips/${lang}.f32`, Buffer.concat(clips.map((clip) => toBuffer(clip.samples))));
    const { samples } = joinClips(clips, PACE_GAP_SEC);
    files.set(`/pace/${lang}.f32`, toBuffer(samples.slice(0, PACE_SECONDS * SAMPLE_RATE)));
  }
  return files;
}

const summarizePace = ({ delays, rewrites, cpuMs }) => ({
  medianSec: round(percentile(delays, 0.5), 2),
  p90Sec: round(percentile(delays, 0.9), 2),
  rewrites,
  words: delays.length,
  cpuMs: round(cpuMs, 0),
});

async function loadAllClips(tasks, count) {
  const entries = [];
  const langs = tasks.every((name) => PACE_ONLY_TASKS.includes(name)) ? PACE_LANGUAGES : LANGUAGES;
  for (const lang of langs) entries.push([lang, await loadClips(lang, count, path.join(CACHE_DIR, 'fleurs'))]);
  return Object.fromEntries(entries);
}

async function loadTranslationSet() {
  const langs = LANGUAGES.filter((lang) => lang !== 'vi');
  return { langs, texts: await loadParallelTexts(langs, TRANSLATION_SENTENCES, path.join(CACHE_DIR, 'fleurs')) };
}

/** Mỗi mục trả về kết quả của riêng nó; phần đã nghe được giữ lại cho mục bản dịch. */
function createTasks({ page, clipsByLang, files }) {
  const workers = Math.max(1, Math.min(8, Math.floor(os.availableParallelism() / 2)));
  let heard = null;
  const videosFile = path.join(ROOT, 'bench/videos.json');
  return {
    ...createRealisticTasks({ page, clipsByLang, files, workers, cacheDir: CACHE_DIR, videosFile }),
    recognition: async () => {
      const outcome = await measureRecognition({ page, clipsByLang, workers });
      heard = outcome.heard;
      return outcome.scores;
    },
    latency: () => measureLatency({ page, langs: PACE_LANGUAGES, summarize: summarizePace }),
    timing: () => measureTiming({ root: ROOT, cacheDir: CACHE_DIR, clips: clipsByLang.en }),
    translation: async () => measureTranslation({ page, ...(await loadTranslationSet()), clipsByLang, heard }),
    'translation-ai': async () =>
      measureAiTranslation({ page, ...(await loadTranslationSet()), cacheDir: CACHE_DIR }),
  };
}

/** Chạy lần lượt: đo độ trễ lúc máy đang bận thì con số không còn đúng. Một mục lỗi không làm mất mục khác. */
async function runTasks(names, tasks, onResult) {
  const results = {};
  for (const name of TASKS.filter((item) => names.includes(item))) {
    try {
      results[name] = await timed(TASK_LABELS[name], tasks[name]);
      onResult({ [name]: results[name] });
    } catch (error) {
      print(`✖ ${TASK_LABELS[name]}: ${error instanceof Error ? error.message : error}`);
      process.exitCode = 1;
    }
  }
  return results;
}

async function prepare(names, clips) {
  const pageDir = path.join(CACHE_DIR, 'page');
  await buildPage(pageDir);
  if (names.includes('timing')) buildExtension();
  return { pageDir, clipsByLang: await loadAllClips(names, clips) };
}

async function main() {
  const { tasks: names, clips } = readOptions();
  const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/manifest.json'), 'utf8'));
  const { pageDir, clipsByLang } = await timed('Chuẩn bị', () => prepare(names, clips));
  const keepsResults = clips === DEFAULT_CLIPS;

  const files = createAudioFiles(clipsByLang);
  const results = await withServer({ root: pageDir, files }, (origin) =>
    withChrome({ cacheDir: CACHE_DIR, profile: 'page' }, async (browser) => {
      const page = await browser.open(`${origin}/`);
      const { product } = await browser.send('Browser.getVersion');
      const chrome = product.replace('Headless', '');
      const environment = { chrome, cores: os.availableParallelism(), platform: process.platform, clips };
      return runTasks(names, createTasks({ page, clipsByLang, files }), (partial) => {
        if (keepsResults) saveResults(RESULTS_DIR, { version, environment, results: partial });
      });
    }),
  );

  if (Object.keys(results).length > 0) printReport(results, readPrevious(RESULTS_DIR, version));
  const saved = `Đã lưu: bench/results/${version}.json`;
  print(`\n${keepsResults ? saved : `Không lưu kết quả vì số câu khác mặc định (${DEFAULT_CLIPS}).`}`);
}

main().catch((error) => {
  console.error(`\n✖ ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
});
