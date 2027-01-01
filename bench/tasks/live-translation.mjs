import { chrF, mean, percentile, round, tokenizeForScoring } from '../lib/metrics.mjs';
import { joinClips, SAMPLE_RATE } from '../lib/wav.mjs';
import { prepareTranslator } from './recognition.mjs';

/** Người Việt đọc kịp khoảng chừng này chữ cái mỗi giây; nhanh hơn thì dòng dịch trôi mất trước khi đọc xong. */
const READABLE_CHARS_PER_SEC = 21;
/** Nghỉ giữa hai câu, gần giống lời nói liên tục trong video. */
const GAP_SEC = 0.8;
const SAME_SENTENCE_OVERLAP = 0.5;
/** Bản dịch cuối ở trên màn hình ngắn hơn mức này thì coi như người xem không thấy. */
const SEEN_SEC = 1;
/** Bản trước đã có chừng này phần đầu của bản cuối thì coi như người xem đã đọc gần hết. */
const NEARLY_FINAL = 0.7;
/** Dòng mới bắt đầu xa hơn chừng này của dòng cũ thì là sang trang, không phải sửa chữ. */
const PAGE_TURN = 0.4;

const simplify = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** Phần đầu giống nhau bao nhiêu: bản nháp sau của cùng một câu luôn bắt đầu gần như bản trước. */
function sharedStart(a, b) {
  const [left, right] = [simplify(a), simplify(b)];
  let length = 0;
  while (length < Math.min(left.length, right.length) && left[length] === right[length]) length += 1;
  return length / Math.max(1, Math.min(left.length, right.length));
}

/** Gộp các bản nháp của cùng một câu: người xem thấy chúng như một dòng đang đổi chữ. */
export function groupDrafts(shown) {
  const groups = [];
  for (const item of shown) {
    const last = groups.at(-1);
    if (last && sharedStart(last.at(-1).source, item.source) >= SAME_SENTENCE_OVERLAP) last.push(item);
    else groups.push([item]);
  }
  return groups;
}

/** Câu dài hiện thành nhiều trang: gom các lần sửa của từng trang, trang sau bắt đầu xa hơn trong bản dịch. */
export function splitPages(group) {
  const pages = [];
  for (const item of group) {
    const offset = item.offset ?? 0;
    const startsAfter = (page) => offset >= (page.at(-1).offset ?? 0) + PAGE_TURN * page.at(-1).line.length;
    let same = null;
    while (pages.length > 0 && !startsAfter(pages.at(-1))) same = pages.pop();
    pages.push([...(same ?? []), item]);
  }
  return pages;
}

const finalText = (group) => splitPages(group).map((page) => page.at(-1).line).join(' ');

/** Dòng dịch đang đọc mà chữ phía trước bị đổi, chứ không chỉ dài thêm. */
function countRewrites(group) {
  return group.filter(({ line }, i) => {
    const before = i > 0 ? tokenizeForScoring(group[i - 1].line, 'vi') : [];
    const words = tokenizeForScoring(line, 'vi');
    return before.some((word, at) => word !== words[at]);
  }).length;
}

/** Lúc nội dung cuối cùng của dòng dịch (gần như) hiện đủ. */
function finalShownAt(group) {
  const words = group.map(({ line }) => tokenizeForScoring(line, 'vi'));
  const last = words.at(-1);
  const isNearlyFinal = (items) => items.length >= NEARLY_FINAL * last.length && items.every((word, i) => word === last[i]);
  const firstOther = words.findLastIndex((items) => !isNearlyFinal(items));
  return group[Math.min(firstOther + 1, group.length - 1)].at;
}

function findSentence(group, sentences) {
  const scores = sentences.map(({ text }) => chrF([[group.at(-1).source, text]]));
  return scores.indexOf(Math.max(...scores));
}

/** `sentences`: câu gốc, bản dịch mẫu, bản dịch cả câu, và lúc nói xong câu đó. */
export function summarizeLive(shown, sentences, totalSec) {
  const groups = groupDrafts(shown);
  const perSentence = sentences.map(() => []);
  for (const group of groups) perSentence[findSentence(group, sentences)].push(group);
  const finals = perSentence.map((items) => items.map(finalText).join(' '));
  const delays = perSentence.flatMap((items, i) => (items.length > 0 ? [Math.max(0, items.at(-1).at(-1).at - sentences[i].endSec)] : []));
  const speeds = groups.map((group, i) => {
    const until = groups[i + 1]?.[0].at ?? totalSec;
    return finalText(group).length / Math.max(0.1, until - group[0].at);
  });
  const vanished = groups.filter((group, i) => i + 1 < groups.length && groups[i + 1][0].at - finalShownAt(splitPages(group).at(-1)) < SEEN_SEC);
  const score = (outputs) => round(chrF(outputs.map((output, i) => [output, sentences[i].vi])));
  return {
    chrF: score(finals),
    wholeSentenceChrF: score(sentences.map((item) => item.whole)),
    missing: finals.filter((line) => !line).length,
    rewritesPerSentence: round(mean(perSentence.map((items) => items.reduce((sum, group) => sum + splitPages(group).reduce((count, page) => count + countRewrites(page), 0), 0)))),
    linesPerSentence: round(groups.length / sentences.length),
    delaySec: round(percentile(delays, 0.5)),
    tooFastPercent: round((100 * speeds.filter((speed) => speed > READABLE_CHARS_PER_SEC).length) / Math.max(1, groups.length), 0),
    vanishedPercent: round((100 * vanished.length) / Math.max(1, groups.length), 0),
    sentences: sentences.length,
  };
}

export const joinForLive = (clips) => joinClips(clips, GAP_SEC);

/** Vừa nghe vừa dịch đúng tốc độ thật, rồi chấm đúng những dòng dịch đã hiện trên video. */
export async function measureLiveTranslation({ page, clipsByLang }) {
  const langs = Object.keys(clipsByLang);
  const whole = {};
  for (const lang of langs) {
    if (!(await prepareTranslator(page, lang))) throw new Error('Chrome này không có bộ dịch tích hợp');
    whole[lang] = await page.evaluate(`bench.translate(${JSON.stringify(clipsByLang[lang].map(({ text }) => text))})`);
  }
  const shown = await page.evaluate(`bench.live(${JSON.stringify(langs)})`);
  const scores = langs.map((lang) => {
    const { samples, spans } = joinForLive(clipsByLang[lang]);
    const sentences = clipsByLang[lang].map(({ text, vi }, i) => ({ text, vi, whole: whole[lang][i], endSec: spans[i].endSec }));
    return [lang, summarizeLive(shown[lang], sentences, samples.length / SAMPLE_RATE)];
  });
  return { scores: Object.fromEntries(scores), details: shown };
}
