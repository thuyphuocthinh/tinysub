export const SAMPLE_RATE = 16_000;

const PCM = 1;
const FLOAT = 3;

export function parseWav(buffer) {
  let format = null;
  for (let at = 12; at + 8 <= buffer.length; ) {
    const id = buffer.toString('latin1', at, at + 4);
    const size = buffer.readUInt32LE(at + 4);
    const body = buffer.subarray(at + 8, at + 8 + size);
    if (id === 'fmt ') {
      format = { tag: body.readUInt16LE(0), rate: body.readUInt32LE(4), bits: body.readUInt16LE(14) };
    }
    if (id === 'data') return decode(body, format);
    at += 8 + size + (size % 2);
  }
  throw new Error('WAV has no data');
}

function decode(body, format) {
  if (format?.rate !== SAMPLE_RATE) throw new Error(`Unexpected WAV format: ${JSON.stringify(format)}`);
  if (format.bits === 32 && (format.tag === FLOAT || format.tag === PCM)) {
    return Float32Array.from({ length: body.length >> 2 }, (_, i) => body.readFloatLE(i * 4));
  }
  if (format.bits === 16) {
    return Float32Array.from({ length: body.length >> 1 }, (_, i) => body.readInt16LE(i * 2) / 32_768);
  }
  throw new Error(`Unexpected WAV format: ${JSON.stringify(format)}`);
}

export function encodeWav(samples) {
  const out = Buffer.alloc(44 + samples.length * 2);
  out.write('RIFF', 0);
  out.writeUInt32LE(36 + samples.length * 2, 4);
  out.write('WAVEfmt ', 8);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(PCM, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(SAMPLE_RATE, 24);
  out.writeUInt32LE(SAMPLE_RATE * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36);
  out.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((value, i) => {
    out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, value)) * 32_767), 44 + i * 2);
  });
  return out;
}

/** Nối các câu thành một bản thu, nhớ câu nào nằm ở giây nào. */
export function joinClips(clips, gapSec) {
  const gap = Math.round(gapSec * SAMPLE_RATE);
  const total = clips.reduce((sum, clip) => sum + clip.samples.length + gap, 0);
  const samples = new Float32Array(total);
  let offset = 0;
  const spans = clips.map((clip) => {
    samples.set(clip.samples, offset);
    const speech = findSpeech(clip.samples);
    const span = { startSec: offset / SAMPLE_RATE + speech.startSec, endSec: offset / SAMPLE_RATE + speech.endSec };
    offset += clip.samples.length + gap;
    return span;
  });
  return { samples, spans };
}

/** Lúc bắt đầu và kết thúc tiếng nói, đo bằng độ lớn âm thanh (khung 20 ms). */
export function findSpeech(samples) {
  const frame = SAMPLE_RATE / 50;
  const levels = Array.from({ length: Math.floor(samples.length / frame) }, (_, i) =>
    Math.hypot(...samples.subarray(i * frame, (i + 1) * frame)),
  );
  const threshold = Math.max(...levels) * 0.08;
  // Hai khung liền nhau mới tính, để một tiếng lách tách không bị coi là lời nói.
  const isSpeech = (i) => levels[i] > threshold && (levels[i + 1] ?? 0) > threshold;
  const indexes = levels.map((_, i) => i).filter(isSpeech);
  return { startSec: (indexes[0] ?? 0) / 50, endSec: ((indexes.at(-1) ?? levels.length) + 2) / 50 };
}
