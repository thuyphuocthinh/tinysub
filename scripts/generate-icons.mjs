import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ICON_DIR = path.join(ROOT, 'public/icons');

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    crc ^= buffer[i];
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBytes = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])), 0);
  return Buffer.concat([length, typeBytes, data, crc]);
}

function renderIconPng(size) {
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  const radius = size * 0.22;

  for (let y = 0; y < size; y++) {
    const row = y * stride;
    raw[row] = 0;
    for (let x = 0; x < size; x++) {
      const dx = Math.max(0, radius - x, x - (size - 1 - radius));
      const dy = Math.max(0, radius - y, y - (size - 1 - radius));
      const inside = dx * dx + dy * dy <= radius * radius;
      const offset = row + 1 + x * 4;
      if (!inside) continue;

      const nx = x / size;
      const ny = y / size;
      const topBar = ny >= 0.56 && ny <= 0.66 && nx >= 0.18 && nx <= 0.82;
      const bottomBar = ny >= 0.72 && ny <= 0.8 && nx >= 0.26 && nx <= 0.74;
      const pulseDot = (nx - 0.5) ** 2 + (ny - 0.34) ** 2 <= 0.11 ** 2;

      if (topBar || bottomBar) {
        raw[offset] = 248;
        raw[offset + 1] = 250;
        raw[offset + 2] = 252;
        raw[offset + 3] = 255;
      } else if (pulseDot) {
        raw[offset] = 56;
        raw[offset + 1] = 189;
        raw[offset + 2] = 248;
        raw[offset + 3] = 255;
      } else {
        raw[offset] = 15;
        raw[offset + 1] = 23;
        raw[offset + 2] = 42;
        raw[offset + 3] = 255;
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

fs.mkdirSync(ICON_DIR, { recursive: true });
for (const size of [16, 48, 128]) {
  fs.writeFileSync(path.join(ICON_DIR, `icon-${size}.png`), renderIconPng(size));
}
process.stdout.write('Generated TinySub PNG icons (16, 48, 128).\n');
