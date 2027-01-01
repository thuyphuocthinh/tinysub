import { wait } from '../lib/chrome.mjs';
import { print } from '../lib/log.mjs';
import { chrF, countErrors, errorUnit, round } from '../lib/metrics.mjs';

const MAX_TRANSLATOR_ATTEMPTS = 5;
const TRANSLATOR_RETRY_MS = 3_000;

/** Phần nghe: bao nhiêu phần trăm từ (hoặc chữ) bị sai so với câu mẫu. */
export async function measureRecognition({ page, clipsByLang, workers }) {
  const sets = Object.entries(clipsByLang).map(([lang, clips]) => ({
    key: lang,
    lang,
    lengths: clips.map((clip) => clip.samples.length),
  }));
  const heard = await page.evaluate(`bench.recognize(${JSON.stringify(sets)}, ${workers})`);
  const scores = Object.entries(clipsByLang).map(([lang, clips]) => {
    const counts = clips.map((clip, i) => countErrors(heard[lang][i].text, [clip.text, clip.normalized], lang));
    const errors = counts.reduce((sum, item) => sum + item.errors, 0);
    const total = counts.reduce((sum, item) => sum + item.total, 0);
    return [lang, { unit: errorUnit(lang), errorPercent: round((100 * errors) / total), clips: clips.length }];
  });
  return { scores: Object.fromEntries(scores), heard };
}

/** Phụ đề trực tiếp: từ nói xong bao lâu thì hiện, và chữ đã hiện bị sửa mấy lần. */
export async function measureLatency({ page, langs, summarize }) {
  const results = await page.evaluate(`bench.pace(${JSON.stringify(langs)})`);
  return Object.fromEntries(Object.entries(results).map(([lang, result]) => [lang, summarize(result)]));
}

/** Chrome mới mở đôi khi từ chối gói dịch đã tải sẵn; chờ một chút rồi xin lại là được. */
export async function prepareTranslator(page, lang) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await page.evaluate(`bench.prepareTranslator(${JSON.stringify(lang)}, 'vi')`);
    } catch (error) {
      if (attempt >= MAX_TRANSLATOR_ATTEMPTS) throw error;
      await wait(TRANSLATOR_RETRY_MS);
    }
  }
}

/** Bản dịch chế độ Nhanh. `heardLossPoints` là phần điểm mất đi vì nghe sai. */
export async function measureTranslation({ page, langs, texts, clipsByLang, heard }) {
  const results = {};
  for (const lang of langs) {
    print(`  Chuẩn bị gói dịch ${lang} → vi (lần đầu phải tải, có thể mất vài phút)…`);
    const ready = await prepareTranslator(page, lang);
    if (!ready) throw new Error('Chrome này không có bộ dịch tích hợp');
    const translate = (items) => page.evaluate(`bench.translate(${JSON.stringify(items)})`);
    const score = (outputs, sources) => chrF(outputs.map((output, i) => [output, sources[i].vi]));

    const sentences = texts[lang];
    const outputs = await translate(sentences.map((item) => item.text));
    results[lang] = { chrF: round(score(outputs, sentences)), sentences: sentences.length };

    const clips = clipsByLang?.[lang];
    if (!clips || !heard?.[lang]) continue;
    const fromText = await translate(clips.map((clip) => clip.text));
    const fromHeard = [];
    for (const { cues } of heard[lang]) fromHeard.push((await translate(cues)).join(' '));
    results[lang].heardLossPoints = round(score(fromText, clips) - score(fromHeard, clips));
  }
  return results;
}
