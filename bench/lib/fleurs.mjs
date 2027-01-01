/** Bộ câu cố định lấy từ FLEURS (Google, CC BY 4.0). Ghim phiên bản để mọi lần đo dùng cùng câu. */
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { createGunzip } from 'node:zlib';
import { print } from './log.mjs';
import { parseWav } from './wav.mjs';

const REVISION = '70bb2e84b976b7e960aa89f1c648e09c59f894dd';
const BASE_URL = `https://huggingface.co/datasets/google/fleurs/resolve/${REVISION}/data`;
const CONFIGS = { vi: 'vi_vn', en: 'en_us', ja: 'ja_jp', ko: 'ko_kr', 'zh-Hans': 'cmn_hans_cn' };
const TAR_BLOCK = 512;

export const LANGUAGES = Object.keys(CONFIGS);

async function request(url) {
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}: ${url}`);
  return response;
}

/** Ghi qua tệp tạm để lần tải bị ngắt giữa chừng không để lại tệp hỏng. */
function writeAtomic(file, data) {
  fs.writeFileSync(`${file}.part`, data);
  fs.renameSync(`${file}.part`, file);
}

async function readSentences(lang, cacheDir) {
  const file = path.join(cacheDir, `${lang}.tsv`);
  if (!fs.existsSync(file)) {
    const response = await request(`${BASE_URL}/${CONFIGS[lang]}/test.tsv`);
    writeAtomic(file, await response.text());
  }
  const rows = fs.readFileSync(file, 'utf8').split('\n').map((line) => line.trimEnd().split('\t'));
  return rows
    .filter((columns) => columns.length > 3)
    .map(([id, wav, text, normalized]) => ({ id, wav, text, normalized }));
}

function parseTarHeader(header) {
  const text = (start, length) => header.toString('latin1', start, start + length).replace(/\0.*$/s, '');
  return { name: path.posix.basename(text(0, 100)), size: Number.parseInt(text(124, 12).trim(), 8) || 0 };
}

/** Đọc tuần tự kho nén và dừng ngay khi đủ câu, không phải tải cả kho. */
async function* readTarFiles(url) {
  const response = await request(url);
  let pending = Buffer.alloc(0);
  for await (const chunk of Readable.fromWeb(response.body).pipe(createGunzip())) {
    pending = Buffer.concat([pending, chunk]);
    while (pending.length >= TAR_BLOCK) {
      const { name, size } = parseTarHeader(pending);
      const end = TAR_BLOCK + Math.ceil(size / TAR_BLOCK) * TAR_BLOCK;
      if (pending.length < end) break;
      if (size > 0) yield { name, data: pending.subarray(TAR_BLOCK, TAR_BLOCK + size) };
      pending = pending.subarray(end);
    }
  }
}

async function downloadClips(lang, count, cacheDir) {
  const byWav = new Map((await readSentences(lang, cacheDir)).map((row) => [row.wav, row]));
  const reference = new Map((await readSentences('vi', cacheDir)).map((row) => [row.id, row.text]));
  const clips = new Map();
  for await (const { name, data } of readTarFiles(`${BASE_URL}/${CONFIGS[lang]}/audio/test.tar.gz`)) {
    const row = byWav.get(name);
    if (!row || clips.has(row.id) || !reference.has(row.id)) continue;
    const { id, text, normalized } = row;
    clips.set(id, { id, text, normalized, vi: reference.get(id), samples: parseWav(data) });
    if (clips.size >= count) break;
  }
  return [...clips.values()];
}

/** `count` câu đầu tiên của bộ kiểm tra, mỗi câu một người đọc. */
export async function loadClips(lang, count, cacheDir) {
  fs.mkdirSync(cacheDir, { recursive: true });
  const base = path.join(cacheDir, `${lang}-${count}`);
  if (!fs.existsSync(`${base}.json`)) {
    print(`  Tải ${count} câu mẫu ${lang}…`);
    const clips = await downloadClips(lang, count, cacheDir);
    const bytes = clips.map(({ samples }) => Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength));
    writeAtomic(`${base}.f32`, Buffer.concat(bytes));
    const meta = clips.map(({ samples, ...rest }) => ({ ...rest, length: samples.length }));
    writeAtomic(`${base}.json`, JSON.stringify(meta));
  }
  const audio = fs.readFileSync(`${base}.f32`);
  const all = new Float32Array(audio.buffer, audio.byteOffset, audio.byteLength / 4);
  let offset = 0;
  return JSON.parse(fs.readFileSync(`${base}.json`, 'utf8')).map(({ length, ...rest }) => {
    const samples = all.slice(offset, offset + length);
    offset += length;
    return { ...rest, samples };
  });
}

/** Cùng những câu đó ở mọi ngôn ngữ, kèm bản tiếng Việt do người dịch. */
export async function loadParallelTexts(langs, count, cacheDir) {
  fs.mkdirSync(cacheDir, { recursive: true });
  const tables = new Map();
  for (const lang of new Set(['vi', ...langs])) {
    tables.set(lang, new Map((await readSentences(lang, cacheDir)).map((row) => [row.id, row.text])));
  }
  const ids = [...tables.get('vi').keys()]
    .filter((id) => [...tables.values()].every((table) => table.has(id)))
    .sort((a, b) => Number(a) - Number(b))
    .slice(0, count);
  return Object.fromEntries(
    langs.map((lang) => [
      lang,
      ids.map((id) => ({ id, text: tables.get(lang).get(id), vi: tables.get('vi').get(id) })),
    ]),
  );
}
