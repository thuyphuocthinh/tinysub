import { TINYASR_TARGET_SAMPLE_RATE } from '../domain/tinyasr.types';

const BLOCK_SEC = 30;
/** Nghe thêm hai đầu mỗi khối rồi cắt bỏ, để chỗ nối không có tiếng lách tách. */
const PAD_SEC = 1;
const FULL_SEC = BLOCK_SEC + 2 * PAD_SEC;
/** Lệch ít hơn mức này là do làm tròn; nhiều hơn là tệp có quãng trống thật. */
const GAP_SEC = 0.05;

/** Nhận âm thanh từng mẩu và ghép thành một dải 16 kHz, mỗi lúc chỉ giữ một khối 32 giây ở tần số gốc. */
export class Pcm16kWriter {
  private readonly block: Float32Array<ArrayBuffer>;
  private filled: number;
  private output: Float32Array<ArrayBuffer>;
  private written = 0;
  private heardFrames = 0;

  constructor(
    private readonly rate: number,
    expectedSec: number,
  ) {
    this.block = new Float32Array(FULL_SEC * rate);
    this.filled = PAD_SEC * rate;
    this.output = new Float32Array(Math.ceil((expectedSec + 1) * TINYASR_TARGET_SAMPLE_RATE));
  }

  /** `atSec`: mốc của mẩu này trong tệp, để phụ đề không lệch khi tiếng bắt đầu muộn hơn hình. */
  async push(samples: Float32Array, atSec: number): Promise<void> {
    const gapFrames = Math.round(atSec * this.rate) - this.heardFrames;
    if (gapFrames > GAP_SEC * this.rate) await this.append(new Float32Array(gapFrames));
    const early = gapFrames < -GAP_SEC * this.rate ? Math.min(samples.length, -gapFrames) : 0;
    await this.append(samples.subarray(early));
  }

  async finish(): Promise<Float32Array<ArrayBuffer>> {
    const total = Math.ceil((this.heardFrames / this.rate) * TINYASR_TARGET_SAMPLE_RATE);
    while (this.written < total) {
      this.block.fill(0, this.filled);
      await this.drain();
    }
    return this.output.subarray(0, total);
  }

  private async append(samples: Float32Array): Promise<void> {
    this.heardFrames += samples.length;
    for (let at = 0; at < samples.length; ) {
      const piece = samples.subarray(at, at + this.block.length - this.filled);
      this.block.set(piece, this.filled);
      this.filled += piece.length;
      at += piece.length;
      if (this.filled === this.block.length) await this.drain();
    }
  }

  private async drain(): Promise<void> {
    const context = new OfflineAudioContext(1, FULL_SEC * TINYASR_TARGET_SAMPLE_RATE, TINYASR_TARGET_SAMPLE_RATE);
    const buffer = new AudioBuffer({ length: this.block.length, sampleRate: this.rate, numberOfChannels: 1 });
    buffer.copyToChannel(this.block, 0);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    source.start();
    const rendered = (await context.startRendering()).getChannelData(0);
    const from = PAD_SEC * TINYASR_TARGET_SAMPLE_RATE;
    this.write(rendered.subarray(from, from + BLOCK_SEC * TINYASR_TARGET_SAMPLE_RATE));
    this.block.copyWithin(0, BLOCK_SEC * this.rate);
    this.filled = Math.max(0, this.filled - BLOCK_SEC * this.rate);
  }

  private write(samples: Float32Array): void {
    const needed = this.written + samples.length;
    if (needed > this.output.length) {
      const larger = new Float32Array(Math.ceil(needed * 1.25));
      larger.set(this.output);
      this.output = larger;
    }
    this.output.set(samples, this.written);
    this.written = needed;
  }
}
