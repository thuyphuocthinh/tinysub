import fs from 'node:fs';
import path from 'node:path';
import { print } from './log.mjs';

const MAX_CPU_DIFFERENCE = 0.15;

/** Mỗi chỉ số: tên hiện ra, cách lấy, đơn vị, số lẻ chiều nào là tốt hơn, và `noise`: mức dao động khi đo lại cùng một bản. */
const METRICS = [
  { task: 'recognition', label: (lang, row) => `Nghe ${lang} (${row.unit}, sai)`, key: 'errorPercent', suffix: '%', lowerIsBetter: true },
  { task: 'latency', label: (lang) => `Độ trễ ${lang} (trung vị)`, key: 'medianSec', suffix: ' s', lowerIsBetter: true, noise: 0.15 },
  { task: 'latency', label: (lang) => `Độ trễ ${lang} (10% chậm nhất)`, key: 'p90Sec', suffix: ' s', lowerIsBetter: true, noise: 0.5 },
  { task: 'latency', label: (lang) => `Chữ bị sửa ${lang}`, key: 'rewrites', suffix: ' lần', lowerIsBetter: true, noise: 2 },
  { task: 'timing', label: () => 'Mốc đầu câu lệch (trung bình)', key: 'startErrorMeanSec', suffix: ' s', lowerIsBetter: true, noise: 0.05 },
  { task: 'timing', label: () => 'Mốc đầu câu lệch (nhiều nhất)', key: 'startErrorMaxSec', suffix: ' s', lowerIsBetter: true, noise: 0.1 },
  { task: 'timing', label: () => 'Mốc cuối câu lệch (trung bình)', key: 'endErrorMeanSec', suffix: ' s', lowerIsBetter: true, noise: 0.05 },
  { task: 'timing', label: (_, row) => `Câu có trong lịch sử (trên ${row.linesPlayed})`, key: 'linesFound', suffix: '', lowerIsBetter: false },
  { task: 'translation', label: (lang) => `Dịch ${lang} → vi (chrF)`, key: 'chrF', suffix: '', lowerIsBetter: false },
  { task: 'translation-ai', label: (lang) => `Dịch AI ${lang} → vi (chrF)`, key: 'chrF', suffix: '', lowerIsBetter: false },
  { task: 'translation-ai', label: (lang, row) => `Dịch AI ${lang}: câu AI không trả lời (trên ${row.sentences})`, key: 'unanswered', suffix: '', lowerIsBetter: true },
  { task: 'translation-ai', label: (lang) => `Dịch AI ${lang}: thời gian mỗi câu`, key: 'medianSec', suffix: ' s', lowerIsBetter: true, noise: 0.3 },
  { task: 'translation', label: (lang) => `Dịch ${lang}: điểm mất vì nghe sai`, key: 'heardLossPoints', suffix: '', lowerIsBetter: true },
  { task: 'video', label: (lang, row) => `Video thật ${lang} (${row.videos} video, sai)`, key: 'errorPercent', suffix: '%', lowerIsBetter: true },
  { task: 'hard-audio', label: (lang) => `Có nhạc nền ${lang} (sai)`, key: 'musicErrorPercent', suffix: '%', lowerIsBetter: true },
  { task: 'hard-audio', label: (lang) => `Có tiếng ồn ${lang} (sai)`, key: 'noiseErrorPercent', suffix: '%', lowerIsBetter: true },
  { task: 'hard-audio', label: (lang) => `Nói nối nhau ${lang} (sai)`, key: 'conversationErrorPercent', suffix: '%', lowerIsBetter: true },
  { task: 'hard-audio', label: (lang) => `Nói nối nhau ${lang} (lượt nói bị dính)`, key: 'gluedPercent', suffix: '%', lowerIsBetter: true },
  { task: 'live-translation', label: (lang) => `Dịch lúc phát ${lang} (chrF)`, key: 'chrF', suffix: '', lowerIsBetter: false, noise: 2 },
  { task: 'live-translation', label: (lang) => `Dịch lúc phát ${lang}: đổi chữ mỗi câu`, key: 'rewritesPerSentence', suffix: ' lần', lowerIsBetter: true, noise: 0.3 },
  { task: 'live-translation', label: (lang) => `Dịch lúc phát ${lang}: trễ sau khi nói xong`, key: 'delaySec', suffix: ' s', lowerIsBetter: true, noise: 0.3 },
  { task: 'live-translation', label: (lang) => `Dịch lúc phát ${lang}: dòng trôi quá nhanh`, key: 'tooFastPercent', suffix: '%', lowerIsBetter: true, noise: 8 },
  { task: 'live-translation', label: (lang) => `Dịch lúc phát ${lang}: bản cuối vụt mất`, key: 'vanishedPercent', suffix: '%', lowerIsBetter: true, noise: 8 },
];

/** `timing` không chia theo ngôn ngữ nên được bọc lại cho cùng dạng với các mục khác. */
function toRows(results, task) {
  const value = results?.[task];
  if (!value) return {};
  return task === 'timing' ? { en: value } : value;
}

function compareVersions(a, b) {
  const [left, right] = [a, b].map((item) => item.split('.').map(Number));
  const index = left.findIndex((part, i) => part !== right[i]);
  return index < 0 ? 0 : left[index] - right[index];
}

/** Kết quả của bản gần nhất trước bản đang đo. */
export function readPrevious(resultsDir, version) {
  const versions = fs
    .readdirSync(resultsDir)
    .map((name) => /^(\d+\.\d+\.\d+)\.json$/.exec(name)?.[1])
    .filter((item) => item && compareVersions(item, version) < 0)
    .sort(compareVersions);
  const last = versions.at(-1);
  return last ? JSON.parse(fs.readFileSync(path.join(resultsDir, `${last}.json`), 'utf8')) : null;
}

/** Chỉ đo lại vài mục thì giữ kết quả cũ của các mục kia. */
export function saveResults(resultsDir, { version, environment, results }) {
  const file = path.join(resultsDir, `${version}.json`);
  const existing = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).results : {};
  const merged = { version, environment, results: { ...existing, ...results } };
  fs.writeFileSync(file, `${JSON.stringify(merged, null, 2)}\n`);
  return file;
}

/** Phụ đề trễ bao nhiêu còn tùy máy: máy chạy khác tốc độ thì không so được. */
export function describeMachineChange(row, before) {
  if (!row.cpuMs || !before?.cpuMs) return '';
  const ratio = row.cpuMs / before.cpuMs;
  if (Math.abs(ratio - 1) <= MAX_CPU_DIFFERENCE) return '';
  const percent = Math.round(Math.abs(ratio - 1) * 100);
  return `không so được: máy ${ratio > 1 ? 'chậm' : 'nhanh'} hơn ${percent}%`;
}

export function describeChange(row, previousRow, { key, lowerIsBetter, noise = 0 }) {
  const before = previousRow?.[key];
  if (before === undefined) return '';
  const machineChange = describeMachineChange(row, previousRow);
  if (machineChange) return machineChange;
  const change = row[key] - before;
  if (Math.abs(change) < 0.005) return 'không đổi';
  if (Math.abs(change) <= noise) return 'gần như không đổi';
  const verdict = change < 0 === lowerIsBetter ? 'tốt hơn' : 'kém hơn';
  return `${change > 0 ? '+' : ''}${Number(change.toFixed(2))} (${verdict})`;
}

export function printReport(results, previous) {
  const lines = METRICS.flatMap((metric) =>
    Object.entries(toRows(results, metric.task)).flatMap(([lang, row]) => {
      if (row[metric.key] === undefined) return [];
      const before = toRows(previous?.results, metric.task)[lang];
      const value = `${row[metric.key]}${metric.suffix}`;
      return [[metric.label(lang, row), value, describeChange(row, before, metric)]];
    }),
  );
  const width = Math.max(...lines.map(([label]) => label.length)) + 2;
  print(`\n${'Chỉ số'.padEnd(width)}${'Kết quả'.padEnd(12)}${previous ? `So với ${previous.version}` : ''}`);
  for (const [label, value, change] of lines) {
    print(`${label.padEnd(width)}${value.padEnd(12)}${change}`.trimEnd());
  }
}
