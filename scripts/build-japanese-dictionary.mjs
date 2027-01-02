/**
 * Tạo gói từ điển Nhật - Anh trong `public/dictionary/ja-en/`, chia theo chữ đầu để chỉ đọc phần cần tra.
 * Chạy: pnpm dictionary:ja (tải bản mới nhất), hoặc kèm đường dẫn tới tệp jmdict-eng-*.json có sẵn.
 * Dữ liệu: JMdict của EDRDG (CC BY-SA 4.0), bản JSON của dự án jmdict-simplified.
 * Giấy phép đòi dữ liệu được cập nhật đều, nên chạy lại trước mỗi lần đóng gói gửi cho người khác.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';

const OUT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../public/dictionary/ja-en');
const LATEST = 'https://api.github.com/repos/scriptin/jmdict-simplified/releases/latest';
/** Phải khớp với `SHARD_COUNT` trong src/engine/japanese-dictionary.ts. */
const SHARD_COUNT = 128;
const MAX_SENSES = 4;
const MAX_GLOSSES = 3;
const MAX_FORMS = 3;
const TAR_BLOCK = 512;
const SUFFIXES = ['suf', 'n-suf'];
const ATTACHED = ['ctr', 'pref', ...SUFFIXES];
/** Cộng vào mức đứng sau số, để hai điều nằm chung một con số. */
const ATTACHED_FLAG = 4;

async function download(url) {
  const response = await fetch(url, { headers: { 'User-Agent': 'dictionary-builder' } });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response;
}

/** Tệp tải về chỉ có một tệp JSON bên trong, nên đọc thẳng phần đầu của định dạng tar là đủ. */
function unpackJson(archive) {
  const tar = gunzipSync(archive);
  for (let at = 0; at + TAR_BLOCK <= tar.length; ) {
    const name = tar.toString('utf8', at, at + 100).replace(/\0.*$/s, '');
    const size = Number.parseInt(tar.toString('utf8', at + 124, at + 136), 8) || 0;
    if (name.endsWith('.json')) return tar.toString('utf8', at + TAR_BLOCK, at + TAR_BLOCK + size);
    at += TAR_BLOCK + Math.ceil(size / TAR_BLOCK) * TAR_BLOCK;
  }
  throw new Error('Không thấy tệp JSON trong gói tải về');
}

async function readSource(file) {
  if (file) return JSON.parse(readFileSync(file, 'utf8'));
  const release = await (await download(LATEST)).json();
  const asset = release.assets.find(({ name }) => /^jmdict-eng-\d.*\.json\.tgz$/.test(name));
  if (!asset) throw new Error('Bản phát hành mới nhất không có tệp jmdict-eng');
  const archive = await (await download(asset.browser_download_url)).arrayBuffer();
  return JSON.parse(unpackJson(Buffer.from(archive)));
}

/** Nhóm loại từ của JMdict về đúng các nhãn app đang hiện. */
function toKind(pos) {
  if (/^v/.test(pos)) return 'verb';
  if (/^adj/.test(pos)) return 'adj';
  if (/^adv/.test(pos)) return 'adv';
  if (/^aux/.test(pos)) return 'aux';
  const kinds = { pn: 'pron', conj: 'conj', int: 'intj', prt: 'prt', ctr: 'ctr', suf: 'suf', 'n-suf': 'suf', pref: 'pref', exp: 'exp' };
  return kinds[pos] ?? 'noun';
}

/** Kiểu chia, để chỉ nhận dạng chia khớp với từ gốc. */
function toConjugation(pos) {
  if (pos.startsWith('v1')) return '1';
  if (pos.startsWith('v5')) return '5';
  if (pos === 'vk') return 'k';
  if (pos.startsWith('vs-')) return 's';
  return pos.startsWith('adj-i') ? 'i' : '';
}

function scoreForm(form, word, traits) {
  const isKana = word.kana.includes(form);
  const first = (word.kanji[0] ?? word.kana[0]) === form;
  let score = traits.isCommon ? 1 : 0;
  if (form.common) score = 4;
  if (form.tags.some((tag) => /^(rK|sK|iK|oK|rk|sk|ik|ok)$/.test(tag))) score -= 3;
  if (first) score += 0.5;
  // Viết bằng kana một từ vốn hay viết chữ Hán thì thường là từ khác.
  if (isKana && word.kanji.length > 0 && !traits.usuallyKana) score -= 3;
  return score;
}

/** Từ đếm hợp nhất sau số, rồi tới hậu tố: 5人 là にん, không phải じん. */
function rankAfterNumber(pos) {
  if (pos.includes('ctr')) return 2;
  return pos.some((tag) => SUFFIXES.includes(tag)) ? 1 : 0;
}

function describe(word) {
  const senses = word.sense.slice(0, MAX_SENSES);
  const pos = word.sense.flatMap(({ partOfSpeech }) => partOfSpeech);
  const visible = (form) => !form.tags.some((tag) => /^(sK|sk|iK|ik)$/.test(tag));
  const pick = (forms) => forms.filter(visible).slice(0, MAX_FORMS).map(({ text }) => text);
  const entry = {
    r: pick(word.kana),
    s: senses.map(({ partOfSpeech, gloss }) => [toKind(partOfSpeech[0] ?? ''), gloss.slice(0, MAX_GLOSSES).map(({ text }) => text)]),
  };
  const kanji = pick(word.kanji);
  const usuallyKana = word.sense[0]?.misc.includes('uk') ?? false;
  if (kanji.length > 0) entry.k = kanji;
  if (usuallyKana) entry.u = 1;
  return {
    entry,
    isCommon: [...word.kanji, ...word.kana].some(({ common }) => common),
    usuallyKana,
    conjugation: [...new Set(pos.map(toConjugation))].join(''),
    counter: rankAfterNumber(pos) + (ATTACHED.includes(word.sense[0]?.partOfSpeech[0]) ? ATTACHED_FLAG : 0),
  };
}

const shardOf = (text) => text.codePointAt(0) % SHARD_COUNT;

/** Mỗi mục nằm ở một phần; cách viết bắt đầu bằng chữ khác thì trỏ về phần đó. */
function addWord(word, shards) {
  const traits = describe(word);
  if (traits.entry.r.length === 0 || traits.entry.s.length === 0) return;
  const home = shardOf((traits.entry.k ?? traits.entry.r)[0]);
  const index = shards[home].e.push(traits.entry) - 1;
  for (const form of [...word.kanji, ...word.kana]) {
    const score = scoreForm(form, word, traits);
    // Kana của từ hiếm vốn viết chữ Hán: giữ lại chỉ làm nặng gói và gây nhầm.
    if (score < -2 && word.kana.includes(form)) continue;
    const shard = shardOf(form.text);
    const ref = [score, traits.conjugation, traits.counter, index];
    if (shard !== home) ref.push(home);
    (shards[shard].x[form.text] ??= []).push(ref);
  }
}

async function main() {
  const source = await readSource(process.argv[2]);
  const shards = Array.from({ length: SHARD_COUNT }, () => ({ e: [], x: Object.create(null) }));
  for (const word of source.words) addWord(word, shards);
  rmSync(OUT_DIR, { recursive: true, force: true });
  mkdirSync(OUT_DIR, { recursive: true });
  let bytes = 0;
  shards.forEach((shard, number) => {
    const packed = gzipSync(JSON.stringify(shard), { level: 9 });
    bytes += packed.length;
    writeFileSync(path.join(OUT_DIR, `${number}.json.gz`), packed);
  });
  writeFileSync(path.join(OUT_DIR, 'info.json'), `${JSON.stringify({ source: 'JMdict, EDRDG, CC BY-SA 4.0', date: source.dictDate })}\n`);
  const count = shards.reduce((sum, { e }) => sum + e.length, 0);
  process.stdout.write(`${count} mục, ${(bytes / 1e6).toFixed(2)} MB, dữ liệu ngày ${source.dictDate}\n`);
}

await main();
