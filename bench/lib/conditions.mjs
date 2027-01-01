/** Biến giọng đọc rõ thành tình huống khó hơn mà vẫn giữ nguyên câu mẫu, để biết chính tình huống đó làm sai thêm bao nhiêu. */
import { SAMPLE_RATE } from './wav.mjs';

const power = (samples) => samples.reduce((sum, value) => sum + value * value, 0) / Math.max(1, samples.length);

/** Trộn `noise` vào giọng nói. `snrDb` là giọng to hơn tiếng nền bao nhiêu dB: càng nhỏ càng khó nghe. */
export function mixBackground(samples, noise, snrDb) {
  const background = Float32Array.from(samples, (_, i) => noise[i % noise.length]);
  const scale = Math.sqrt(power(samples) / (power(background) * 10 ** (snrDb / 10) || 1));
  const mixed = samples.map((value, i) => value + background[i] * scale);
  const peak = mixed.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
  return peak > 1 ? mixed.map((value) => value / peak) : mixed;
}

/** Mỗi câu lấy một khúc nhạc khác nhau, nhưng lần đo nào cũng đúng khúc đó. */
export function addBackground(clips, tracks, snrDb) {
  return clips.map((clip, i) => {
    const track = tracks[i % tracks.length];
    const from = (i * 7 * SAMPLE_RATE) % Math.max(1, track.length - clip.samples.length);
    return { ...clip, samples: mixBackground(clip.samples, track.subarray(from), snrDb) };
  });
}

function trimSilence(samples) {
  const limit = samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0) * 0.04;
  const first = samples.findIndex((value) => Math.abs(value) > limit);
  const last = samples.findLastIndex((value) => Math.abs(value) > limit);
  return samples.slice(Math.max(0, first), last + 1);
}

/** Nhiều người nói nối nhau, chỉ nghỉ `gapSec` giữa hai người. */
export function makeConversations(clips, { size, gapSec }) {
  const gap = new Float32Array(Math.round(gapSec * SAMPLE_RATE));
  const groups = Array.from({ length: Math.floor(clips.length / size) }, (_, i) => clips.slice(i * size, (i + 1) * size));
  return groups.map((group) => {
    const parts = group.flatMap((clip, i) => (i === 0 ? [trimSilence(clip.samples)] : [gap, trimSilence(clip.samples)]));
    const samples = new Float32Array(parts.reduce((sum, part) => sum + part.length, 0));
    let offset = 0;
    for (const part of parts) {
      samples.set(part, offset);
      offset += part.length;
    }
    return { samples, sentences: group.map(({ text, normalized }) => [text, normalized]) };
  });
}
