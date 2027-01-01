/** Tải dữ liệu mẫu: đọc dần kho nén và giữ các đoạn âm thanh trong cache. */
import fs from 'node:fs';
import path from 'node:path';
import { pipeline, Readable } from 'node:stream';
import { createGunzip } from 'node:zlib';

const TAR_BLOCK = 512;
const MAX_RECONNECTS = 20;
const RECONNECT_DELAY_MS = 2_000;

export async function request(url, headers = {}) {
  const response = await fetch(url, { headers });
  if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}: ${url}`);
  return response;
}

/** Kho lớn hay bị ngắt giữa chừng: nối lại và tải tiếp từ đúng byte đang dở. */
async function* readResumable(url) {
  let offset = 0;
  for (let attempt = 0; ; attempt += 1) {
    try {
      const response = await request(url, offset > 0 ? { range: `bytes=${offset}-` } : {});
      if (offset > 0 && response.status !== 206) throw new Error(`Không tải tiếp được: ${url}`);
      for await (const chunk of response.body) {
        offset += chunk.length;
        yield chunk;
      }
      return;
    } catch (error) {
      if (attempt >= MAX_RECONNECTS) throw error;
      await new Promise((resolve) => setTimeout(resolve, RECONNECT_DELAY_MS));
    }
  }
}

/** Ghi qua tệp tạm để lần tải bị ngắt giữa chừng không để lại tệp hỏng. */
export function writeAtomic(file, data) {
  fs.writeFileSync(`${file}.part`, data);
  fs.renameSync(`${file}.part`, file);
}

function parseTarHeader(header) {
  const text = (start, length) => header.toString('latin1', start, start + length).replace(/\0.*$/s, '');
  return { name: path.posix.basename(text(0, 100)), size: Number.parseInt(text(124, 12).trim(), 8) || 0 };
}

/** Đọc tuần tự kho nén và dừng ngay khi đủ câu, không phải tải cả kho. */
export async function* readTarFiles(url) {
  // `pipeline` chuyển lỗi tải sang luồng giải nén và dừng tải khi đã đọc đủ.
  const unzipped = pipeline(Readable.from(readResumable(url)), createGunzip(), () => undefined);
  let pending = Buffer.alloc(0);
  for await (const chunk of unzipped) {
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

/** Mỗi đoạn gồm thông tin và `samples`; âm thanh nằm chung một tệp để đọc nhanh. */
export function saveClips(base, clips) {
  const bytes = clips.map(({ samples }) => Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength));
  writeAtomic(`${base}.f32`, Buffer.concat(bytes));
  writeAtomic(`${base}.json`, JSON.stringify(clips.map(({ samples, ...rest }) => ({ ...rest, length: samples.length }))));
}

export function readClips(base) {
  const audio = fs.readFileSync(`${base}.f32`);
  const all = new Float32Array(audio.buffer, audio.byteOffset, audio.byteLength / 4);
  let offset = 0;
  return JSON.parse(fs.readFileSync(`${base}.json`, 'utf8')).map(({ length, ...rest }) => {
    const samples = all.slice(offset, offset + length);
    offset += length;
    return { ...rest, samples };
  });
}
