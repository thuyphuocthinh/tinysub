import type { AudioSample, InputAudioTrack } from 'mediabunny';
import { mixToMono } from '../domain/mono-mix';
import { TINYASR_TARGET_SAMPLE_RATE } from '../domain/tinyasr.types';
import { Pcm16kWriter } from './pcm-16k-writer';

/** Cả dải 16 kHz nằm trong bộ nhớ: 4 giờ là khoảng 0,9 GB. */
export const MAX_FILE_HOURS = 4;
const SEC_PER_HOUR = 3_600;

export type AudioDecodeErrorCode = 'decode_failed' | 'empty_audio' | 'too_long';

export class AudioDecodeError extends Error {
  constructor(
    public readonly code: AudioDecodeErrorCode,
    cause?: unknown,
  ) {
    super(code, { cause });
    this.name = 'AudioDecodeError';
  }
}

export interface DecodedAudioResult {
  readonly pcm16k: Float32Array<ArrayBuffer>;
  readonly durationSec: number;
}

export interface DecodeOptions {
  readonly signal: AbortSignal;
  /** Từ 0 tới 1. */
  readonly onProgress: (ratio: number) => void;
}

function toMono(sample: AudioSample): Float32Array {
  const channels = Array.from({ length: sample.numberOfChannels }, (_, planeIndex) => {
    const plane = new Float32Array(sample.numberOfFrames);
    sample.copyTo(plane, { planeIndex, format: 'f32-planar' });
    return plane;
  });
  return mixToMono(channels);
}

function assertLength(durationSec: number): void {
  if (durationSec > MAX_FILE_HOURS * SEC_PER_HOUR) throw new AudioDecodeError('too_long');
}

async function readTrack(
  track: InputAudioTrack,
  samples: AsyncIterable<AudioSample>,
  { signal, onProgress }: DecodeOptions,
): Promise<DecodedAudioResult> {
  const expectedSec = await track.computeDuration();
  assertLength(expectedSec);
  let writer: Pcm16kWriter | null = null;
  for await (const sample of samples) {
    try {
      signal.throwIfAborted();
      // Vài loại AAC ghi tần số trong tệp thấp hơn tần số thật sau khi giải mã.
      writer ??= new Pcm16kWriter(sample.sampleRate, expectedSec);
      await writer.push(toMono(sample), sample.timestamp);
      onProgress(Math.min(1, sample.timestamp / expectedSec));
    } finally {
      sample.close();
    }
  }
  const pcm16k = await writer?.finish();
  if (!pcm16k || pcm16k.length === 0) throw new AudioDecodeError('empty_audio');
  return { pcm16k, durationSec: pcm16k.length / TINYASR_TARGET_SAMPLE_RATE };
}

/** Đọc tệp từng đoạn: giải mã cả tệp một lần thì một giờ tiếng đã tốn hơn 5 GB bộ nhớ. */
async function decodeInPieces(file: File, options: DecodeOptions): Promise<DecodedAudioResult | null> {
  const { ALL_FORMATS, AudioSampleSink, BlobSource, Input } = await import('mediabunny');
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  try {
    if (!(await input.canRead())) return null;
    const track = await input.getPrimaryAudioTrack();
    if (!track) throw new AudioDecodeError('empty_audio');
    if (!(await track.canDecode())) return null;
    return await readTrack(track, new AudioSampleSink(track).samples(), options);
  } finally {
    input.dispose();
  }
}

/** Đường dự phòng cho định dạng mà cách trên chưa đọc được. */
async function decodeWhole(file: File, signal: AbortSignal): Promise<DecodedAudioResult> {
  const context = new OfflineAudioContext(1, 1, TINYASR_TARGET_SAMPLE_RATE);
  let decoded: AudioBuffer;
  try {
    decoded = await context.decodeAudioData(await file.arrayBuffer());
  } catch (error: unknown) {
    throw new AudioDecodeError('decode_failed', error);
  }
  signal.throwIfAborted();
  if (decoded.length === 0) throw new AudioDecodeError('empty_audio');
  const channels = Array.from({ length: decoded.numberOfChannels }, (_, index) => decoded.getChannelData(index));
  return { pcm16k: new Float32Array(mixToMono(channels)), durationSec: decoded.duration };
}

export async function decodeAudioFileToPcm16k(
  file: File,
  options: DecodeOptions,
): Promise<DecodedAudioResult> {
  const { signal } = options;
  signal.throwIfAborted();
  try {
    const decoded = await decodeInPieces(file, options);
    if (decoded) return decoded;
  } catch (error: unknown) {
    signal.throwIfAborted();
    if (error instanceof AudioDecodeError) throw error;
    console.warn('TinySub piecewise decoding failed, trying the whole file:', error);
  }
  return decodeWhole(file, signal);
}
