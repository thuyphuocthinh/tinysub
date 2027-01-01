/** Tăng âm lượng khi tiếng quá nhỏ, vì bộ nhận diện bỏ mất lời ở mức đó. Âm lượng bình thường giữ nguyên. */
import { TINYASR_TARGET_SAMPLE_RATE } from './tinyasr.types';

/** Giọng nhỏ hơn mức này mới được tăng, và chỉ tăng tới đây. */
const TARGET_DB = -30;
const MAX_BOOST_DB = 40;
/** Nhỏ hơn nữa thì coi như không có ai nói, tăng lên chỉ nghe thấy tạp âm. */
const SILENCE_DB = -80;
/** Tăng nhanh hơn thì tiếng Nhật có tiếng ồn bị nghe kém đi. */
const RISE_DB_PER_SEC = 20;
/** Độ to được nhớ qua các khoảng nghỉ, để mức tăng không nhấp nhô theo từng câu. */
const LEVEL_FALL_DB_PER_SEC = 0.5;
const MIN_POWER = 1e-12;

function toDecibels(samples: Float32Array): number {
  const power = samples.reduce((sum, value) => sum + value * value, 0) / samples.length;
  return 10 * Math.log10(power + MIN_POWER);
}

function toGain(boostDb: number): number {
  return 10 ** (boostDb / 20);
}

export class QuietSpeechBooster {
  private levelDb = Number.NEGATIVE_INFINITY;
  private boostDb = 0;

  process(samples: Float32Array): Float32Array {
    if (samples.length === 0) return samples;
    const seconds = samples.length / TINYASR_TARGET_SAMPLE_RATE;
    this.levelDb = Math.max(toDecibels(samples), this.levelDb - LEVEL_FALL_DB_PER_SEC * seconds);

    const wanted = this.wantedBoost();
    // Giọng to lên thì hạ ngay từ đầu đoạn để không bị vỡ tiếng.
    const from = Math.min(this.boostDb, wanted);
    this.boostDb = Math.min(wanted, this.boostDb + RISE_DB_PER_SEC * seconds);
    if (this.boostDb === 0) return samples;

    const step = (this.boostDb - from) / samples.length;
    return samples.map((value, i) => Math.max(-1, Math.min(1, value * toGain(from + step * i))));
  }

  private wantedBoost(): number {
    if (this.levelDb < SILENCE_DB) return 0;
    return Math.min(MAX_BOOST_DB, Math.max(0, TARGET_DB - this.levelDb));
  }
}
