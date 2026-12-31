import { TINYASR_TARGET_SAMPLE_RATE } from '../domain/tinyasr.types';

export type AudioDecodeErrorCode = 'decode_failed' | 'empty_audio';

export class AudioDecodeError extends Error {
  constructor(public readonly code: AudioDecodeErrorCode) {
    super(code);
    this.name = 'AudioDecodeError';
  }
}

export interface DecodedAudioResult {
  readonly pcm16k: Float32Array;
  readonly durationSec: number;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
}

export async function decodeAudioFileToPcm16k(
  file: File,
  signal?: AbortSignal,
): Promise<DecodedAudioResult> {
  throwIfAborted(signal);
  const rawBuffer = await file.arrayBuffer();
  throwIfAborted(signal);

  const audioCtx = new AudioContext();
  let decoded: AudioBuffer;
  try {
    decoded = await audioCtx.decodeAudioData(rawBuffer);
  } catch {
    throw new AudioDecodeError('decode_failed');
  } finally {
    await audioCtx.close().catch((error: unknown) => {
      console.warn('TinySub AudioContext close skipped:', error);
    });
  }

  throwIfAborted(signal);
  const targetFrames = Math.ceil(decoded.duration * TINYASR_TARGET_SAMPLE_RATE);
  if (targetFrames <= 0 || decoded.duration <= 0) {
    throw new AudioDecodeError('empty_audio');
  }

  const offline = new OfflineAudioContext(1, targetFrames, TINYASR_TARGET_SAMPLE_RATE);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start(0);

  const rendered = await offline.startRendering();
  throwIfAborted(signal);
  return {
    pcm16k: rendered.getChannelData(0).slice(),
    durationSec: decoded.duration,
  };
}
