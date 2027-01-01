import fs from 'node:fs';
import path from 'node:path';
import { print } from '../lib/log.mjs';
import { chrF, percentile, round } from '../lib/metrics.mjs';
import { prepareTranslator } from './recognition.mjs';

const BATCH = 10;

/** Câu AI bỏ trống thì app hiện bản dịch Nhanh, nên điểm cũng tính như vậy: đây là thứ người xem nhìn thấy. */
export function summarizeAi({ answers, fast, references }) {
  const seen = answers.map(({ text }, i) => text || fast[i]);
  const times = answers.map(({ ms }) => ms / 1_000);
  const score = (outputs) => round(chrF(outputs.map((output, i) => [output, references[i]])));
  return {
    chrF: score(seen),
    fastChrF: score(fast),
    unanswered: answers.filter(({ text }) => !text).length,
    medianSec: round(percentile(times, 0.5), 2),
    p90Sec: round(percentile(times, 0.9), 2),
    sentences: answers.length,
  };
}

async function translateInBatches(page, lang, texts) {
  const answers = [];
  for (let first = 0; first < texts.length; first += BATCH) {
    const part = JSON.stringify(texts.slice(first, first + BATCH));
    answers.push(...(await page.evaluate(`bench.translateWithAi(${JSON.stringify(lang)}, ${part})`)));
  }
  return answers;
}

/** Bản dịch chế độ AI, trên cùng bộ câu với chế độ Nhanh. Từng câu được giữ trong cache để đọc lại. */
export async function measureAiTranslation({ page, langs, texts, cacheDir }) {
  print('  Chuẩn bị AI của Chrome (lần đầu phải tải vài GB)…');
  if (!(await page.evaluate('bench.downloadAi()'))) throw new Error('Chrome trên máy này không chạy được AI tích hợp');
  const results = {};
  const details = {};
  for (const lang of langs) {
    const sentences = texts[lang];
    const sources = sentences.map((item) => item.text);
    const references = sentences.map((item) => item.vi);
    if (!(await prepareTranslator(page, lang))) throw new Error('Chrome này không có bộ dịch tích hợp');
    const fast = await page.evaluate(`bench.translate(${JSON.stringify(sources)})`);
    const answers = await translateInBatches(page, lang, sources);
    results[lang] = summarizeAi({ answers, fast, references });
    details[lang] = sources.map((source, i) => ({ source, reference: references[i], fast: fast[i], ai: answers[i] }));
    fs.writeFileSync(path.join(cacheDir, 'translation-ai.json'), JSON.stringify(details, null, 1));
    print(`  ${lang}: AI ${results[lang].chrF}, Nhanh ${results[lang].fastChrF}`);
  }
  return results;
}
