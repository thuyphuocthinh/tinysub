/** Bộ câu cố định lấy từ FLEURS (Google, CC BY 4.0). Ghim phiên bản để mọi lần đo dùng cùng câu. */
import fs from 'node:fs';
import path from 'node:path';
import { readClips, readTarFiles, request, saveClips, writeAtomic } from './download.mjs';
import { print } from './log.mjs';
import { parseWav } from './wav.mjs';

const REVISION = '70bb2e84b976b7e960aa89f1c648e09c59f894dd';
const BASE_URL = `https://huggingface.co/datasets/google/fleurs/resolve/${REVISION}/data`;
const CONFIGS = { vi: 'vi_vn', en: 'en_us', ja: 'ja_jp', ko: 'ko_kr', 'zh-Hans': 'cmn_hans_cn' };

export const LANGUAGES = Object.keys(CONFIGS);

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
    saveClips(base, await downloadClips(lang, count, cacheDir));
  }
  return readClips(base);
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
