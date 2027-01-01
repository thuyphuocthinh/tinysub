const CHARACTER_BASED = new Set(['ja', 'ko', 'zh-Hans']);
const CHRF_ORDER = 6;
const CHRF_BETA_SQUARED = 4;

/** Tiếng Nhật, Hàn, Trung chấm theo từng chữ, còn lại chấm theo từ. */
export function errorUnit(lang) {
  return CHARACTER_BASED.has(lang) ? 'CER' : 'WER';
}

export function tokenizeForScoring(text, lang) {
  const clean = text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[\p{P}\p{S}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (CHARACTER_BASED.has(lang)) return [...clean.replaceAll(' ', '')];
  return clean ? clean.split(' ') : [];
}

export function editDistance(a, b) {
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (const [i, left] of a.entries()) {
    const row = [i + 1];
    for (const [j, right] of b.entries()) {
      row.push(Math.min(previous[j + 1] + 1, row[j] + 1, previous[j] + Number(left !== right)));
    }
    previous = row;
  }
  return previous[b.length];
}

/** Số viết bằng chữ hay bằng số đều được: lấy cách viết mẫu gần với kết quả hơn. */
export function countErrors(heard, references, lang) {
  const heardTokens = tokenizeForScoring(heard, lang);
  const candidates = references.map((reference) => {
    const tokens = tokenizeForScoring(reference, lang);
    return { errors: editDistance(tokens, heardTokens), total: tokens.length };
  });
  return candidates.reduce((best, item) => (item.errors / item.total < best.errors / best.total ? item : best));
}

function countGrams(text, size) {
  const grams = new Map();
  for (let i = 0; i + size <= text.length; i += 1) {
    const gram = text.slice(i, i + size);
    grams.set(gram, (grams.get(gram) ?? 0) + 1);
  }
  return grams;
}

/** chrF: độ giống bản dịch mẫu theo cụm ký tự, 0–100. `pairs` là [bản dịch, bản mẫu]. */
export function chrF(pairs) {
  const precisions = [];
  const recalls = [];
  for (let size = 1; size <= CHRF_ORDER; size += 1) {
    let matched = 0;
    let inOutput = 0;
    let inReference = 0;
    for (const [output, reference] of pairs) {
      const a = countGrams(output.normalize('NFC').replaceAll(' ', ''), size);
      const b = countGrams(reference.normalize('NFC').replaceAll(' ', ''), size);
      for (const [gram, count] of a) matched += Math.min(count, b.get(gram) ?? 0);
      inOutput += a.values().reduce((sum, count) => sum + count, 0);
      inReference += b.values().reduce((sum, count) => sum + count, 0);
    }
    if (inOutput === 0 || inReference === 0) continue;
    precisions.push(matched / inOutput);
    recalls.push(matched / inReference);
  }
  const precision = mean(precisions);
  const recall = mean(recalls);
  if (precision + recall === 0) return 0;
  return (100 * (1 + CHRF_BETA_SQUARED) * precision * recall) / (CHRF_BETA_SQUARED * precision + recall);
}

export function mean(values) {
  return values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

export function percentile(values, ratio) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * ratio))] ?? 0;
}

export function round(value, digits = 1) {
  return Number(value.toFixed(digits));
}
