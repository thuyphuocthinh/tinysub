import { countErrors, countGluedCues, percentile, round } from '../lib/metrics.mjs';

/** Mỗi đoạn có `sentences`: từng câu kèm các cách viết được chấp nhận. */
function countPassageErrors(heardText, sentences, lang) {
  const spellings = sentences[0].map((_, i) => sentences.map((variants) => variants[i]).join(' '));
  return countErrors(heardText, spellings, lang);
}

export function summarizeErrors(counts) {
  const errors = counts.reduce((sum, item) => sum + item.errors, 0);
  const total = counts.reduce((sum, item) => sum + item.total, 0);
  return round((100 * errors) / total);
}

const toJob = (key, lang, clips) => ({ key, lang, lengths: clips.map(({ samples }) => samples.length) });

/** `sets`: { lang, kind, clips }. Mỗi bộ là một tệp âm thanh riêng tên `<kind>-<lang>`. */
export async function measureHardAudio({ page, sets, workers }) {
  const jobs = sets.map(({ lang, kind, clips }) => toJob(`${kind}-${lang}`, lang, clips));
  const heard = await page.evaluate(`bench.recognize(${JSON.stringify(jobs)}, ${workers})`);
  const results = {};
  for (const { lang, kind, clips } of sets) {
    const replies = heard[`${kind}-${lang}`];
    const counts = clips.map(({ sentences }, i) => countPassageErrors(replies[i].text, sentences, lang));
    results[lang] ??= {};
    results[lang][`${kind}ErrorPercent`] = summarizeErrors(counts);
    if (kind !== 'conversation') continue;
    const glued = clips.map(({ sentences }, i) => countGluedCues(replies[i].cues, sentences.map(([text]) => text), lang));
    const turns = clips.reduce((sum, { sentences }) => sum + sentences.length - 1, 0);
    results[lang].gluedPercent = round((100 * glued.reduce((sum, count) => sum + count, 0)) / turns, 0);
  }
  return results;
}

/** Video thật: phụ đề mẫu do người đăng làm nên cũng có chỗ sai; con số chỉ để so các phiên bản. */
export async function measureVideos({ page, passagesByLang, workers }) {
  const entries = Object.entries(passagesByLang);
  const jobs = entries.map(([lang, clips]) => toJob(`video-${lang}`, lang, clips));
  const heard = await page.evaluate(`bench.recognize(${JSON.stringify(jobs)}, ${workers})`);
  const details = [];
  const scores = entries.map(([lang, clips]) => {
    const counts = clips.map(({ text }, i) => countErrors(heard[`video-${lang}`][i].text, [text], lang));
    const perVideo = counts.map(({ errors, total }) => (100 * errors) / total);
    clips.forEach(({ id, text }, i) => details.push({ lang, id, percent: round(perVideo[i]), text, heard: heard[`video-${lang}`][i] }));
    const worst = round(Math.max(...perVideo));
    return [lang, { errorPercent: summarizeErrors(counts), medianPercent: round(percentile(perVideo, 0.5)), worst, videos: clips.length }];
  });
  return { scores: Object.fromEntries(scores), details };
}
