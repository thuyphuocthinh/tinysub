/** Tìm phần có giọng nói trong một lượt thu, để biết người học có nói không và phát lại cho gọn. */

import { Pcm16kResampler } from './pcm-resampler';

const FRAME_SEC = 0.03;
/** Micro tự tăng tiếng nên phòng im vẫn có tiếng nền: phải so với nền, không chỉ so với một mức cố định. */
const QUIET_SHARE = 0.2;
const ABOVE_NOISE = 3;
const MIN_LEVEL = 0.01;
/** Người nói liền cả lượt thì không còn khoảng lặng để đo nền. */
const MAX_LEVEL = 0.03;
const MIN_VOICE_SEC = 0.25;
const LEAD_SEC = 0.2;
const TAIL_SEC = 0.3;
const TARGET_PEAK = 0.7;
const MAX_GAIN = 4;

export interface VoiceClip {
  readonly samples: Float32Array;
  readonly sampleRate: number;
  readonly startSec: number;
  readonly durationSec: number;
  /** Nói nhỏ thì phát to hơn cho dễ so với câu trong video. */
  readonly gain: number;
}

function measureFrames(samples: Float32Array, frameSize: number): readonly number[] {
  const levels: number[] = [];
  for (let at = 0; at + frameSize <= samples.length; at += frameSize) {
    let power = 0;
    for (const sample of samples.subarray(at, at + frameSize)) power += sample * sample;
    levels.push(Math.sqrt(power / frameSize));
  }
  return levels;
}

/** `null` khi cả lượt im lặng. */
export function findVoice(samples: Float32Array, sampleRate: number): VoiceClip | null {
  const frameSize = Math.max(1, Math.round(sampleRate * FRAME_SEC));
  const levels = measureFrames(samples, frameSize);
  const noise = [...levels].sort((a, b) => a - b)[Math.floor(levels.length * QUIET_SHARE)] ?? 0;
  const threshold = Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, noise * ABOVE_NOISE));
  const isVoice = (level: number): boolean => level >= threshold;
  if (levels.filter(isVoice).length * FRAME_SEC < MIN_VOICE_SEC) return null;

  const frameSec = frameSize / sampleRate;
  const lastVoice = levels.reduce((last, level, at) => (isVoice(level) ? at : last), 0);
  const startSec = Math.max(0, levels.findIndex(isVoice) * frameSec - LEAD_SEC);
  const endSec = Math.min(samples.length / sampleRate, (lastVoice + 1) * frameSec + TAIL_SEC);
  const peak = samples.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0);
  const gain = Math.min(MAX_GAIN, Math.max(1, TARGET_PEAK / peak));
  return { samples, sampleRate, startSec, durationSec: endSec - startSec, gain };
}

/** Đổi phần có giọng về dạng bộ nhận diện cần. */
export function toRecognizerSamples(clip: VoiceClip): Float32Array {
  const { samples, sampleRate, startSec, durationSec, gain } = clip;
  const from = Math.round(startSec * sampleRate);
  const voice = samples.subarray(from, from + Math.round(durationSec * sampleRate));
  // Cắt thành một khối duy nhất: bản thu chỉ dài vài giây.
  const resampler = new Pcm16kResampler(sampleRate, Infinity);
  resampler.push(voice);
  return (resampler.flush() ?? new Float32Array(0)).map((sample) => sample * gain);
}
