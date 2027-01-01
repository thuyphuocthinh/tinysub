/** Đoạn liền mạch từ video YouTube thật (YODAS, CC BY), kèm phụ đề do người đăng video làm. */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { readClips, readTarFiles, request, saveClips } from './download.mjs';
import { print } from './log.mjs';
import { parseWav, SAMPLE_RATE } from './wav.mjs';

const REVISION = '83736300c8c808580bbd989b778c9a847f32e128';
const BASE_URL = `https://huggingface.co/datasets/espnet/yodas/resolve/${REVISION}/data`;
const CONFIGS = { vi: 'vi000', en: 'en000', ja: 'ja000', ko: 'ko000', 'zh-Hans': 'zh000' };
const SHARD = '00000000';

/** Tên tệp có dạng `<video>-<thứ tự>-<bắt đầu>-<kết thúc>`, thời gian tính bằng phần trăm giây. */
export function parseSegmentName(name) {
  const match = /^(.+)-(\d{5})-(\d{8})-(\d{8})/.exec(name);
  if (!match) return null;
  const [video, index, start, end] = match.slice(1);
  return { video, index: Number(index), startSec: Number(start) / 100, endSec: Number(end) / 100 };
}

async function readCaptions(config) {
  const text = await (await request(`${BASE_URL}/${config}/text/${SHARD}.txt`)).text();
  return new Map(text.split('\n').map((line) => [line.slice(0, line.indexOf(' ')), line.slice(line.indexOf(' ') + 1).trim()]));
}

/** Đặt từng câu vào đúng chỗ của nó trong video, giữ nguyên khoảng nghỉ thật. */
export function assemblePassage(segments) {
  const ordered = segments.toSorted((a, b) => a.index - b.index);
  const from = ordered[0].startSec;
  const at = (segment) => Math.round((segment.startSec - from) * SAMPLE_RATE);
  const samples = new Float32Array(Math.max(...ordered.map((item) => at(item) + item.samples.length)));
  for (const segment of ordered) samples.set(segment.samples, at(segment));
  return { text: ordered.map((item) => item.text).join(' '), samples };
}

async function downloadPassages(lang, passages) {
  const config = CONFIGS[lang];
  const captions = await readCaptions(config);
  const missing = passages.map((passage) => ({ ...passage, segments: [] }));
  const isComplete = ({ first, last, segments }) => segments.length === last - first + 1;
  for await (const { name, data } of readTarFiles(`${BASE_URL}/${config}/audio/${SHARD}.tar.gz`)) {
    const segment = parseSegmentName(name);
    const passage = missing.find(
      ({ video, first, last }) => segment?.video === video && segment.index >= first && segment.index <= last,
    );
    if (!passage) continue;
    passage.segments.push({ ...segment, text: captions.get(name.replace('.wav', '')) ?? '', samples: parseWav(data) });
    if (missing.every(isComplete)) break;
  }
  return missing.filter(isComplete).map(({ video, segments }) => ({ id: video, ...assemblePassage(segments) }));
}

export async function loadPassages(lang, passages, cacheDir) {
  fs.mkdirSync(cacheDir, { recursive: true });
  const key = createHash('sha256').update(JSON.stringify(passages)).digest('hex').slice(0, 8);
  const base = path.join(cacheDir, `${lang}-${key}`);
  if (!fs.existsSync(`${base}.json`)) {
    print(`  Tải ${passages.length} đoạn video ${lang}…`);
    saveClips(base, await downloadPassages(lang, passages));
  }
  return readClips(base);
}
