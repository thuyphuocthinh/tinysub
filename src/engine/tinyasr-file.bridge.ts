import {
  TINYASR_TARGET_SAMPLE_RATE,
  type TinyAsrLanguageCode,
  type TinyAsrWord,
} from '../domain/tinyasr.types';
import type { DetectedLanguageResult, TinyLidWasmBridge } from './tinylid-wasm.bridge';
import { isTinyAsrWord, type TinyAsrWasmBridge } from './tinyasr-wasm.bridge';

/** Tìm kỹ hơn để ít sai chữ hơn; phụ đề trực tiếp không dùng vì sẽ bị trễ. */
const FILE_BEAM_WIDTH = 4;
const FILE_PUSH_CHUNK_SAMPLES = 80_000;
const LID_WINDOW_SAMPLES = 160_000;
const MAX_LID_PROBE_WINDOWS = 4;

export interface TinyAsrFileWasmExports {
  readonly tinyasr_file_new: (
    modelPtr: number,
    langPtr: number,
    beamWidth: number,
    errPtr: number,
    errLen: number,
  ) => number;
  readonly tinyasr_file_push: (filePtr: number, pcmPtr: number, sampleCount: number) => void;
  readonly tinyasr_file_next: (filePtr: number) => number;
  readonly tinyasr_file_finish: (filePtr: number) => void;
  readonly tinyasr_file_position: (filePtr: number) => number;
  readonly tinyasr_file_free: (filePtr: number) => void;
}

const FILE_EXPORTS = [
  'tinyasr_file_new',
  'tinyasr_file_push',
  'tinyasr_file_next',
  'tinyasr_file_finish',
  'tinyasr_file_position',
  'tinyasr_file_free',
] as const;

export interface FileWordChunk {
  readonly words: readonly TinyAsrWord[];
  readonly progress: number;
  readonly positionSec: number;
}

export interface FileTranscriptionInput {
  readonly bridge: TinyAsrWasmBridge;
  readonly fileExports: TinyAsrFileWasmExports;
  readonly file: string;
  readonly lang: TinyAsrLanguageCode;
  readonly samples: Float32Array;
  readonly onChunk: (chunk: FileWordChunk) => void;
}

export function extractTinyAsrFileExports(
  raw: WebAssembly.Exports,
): TinyAsrFileWasmExports | null {
  for (const symbol of FILE_EXPORTS) {
    if (typeof raw[symbol] !== 'function') return null;
  }
  return raw as unknown as TinyAsrFileWasmExports;
}

function parseWordsJson(raw: string): TinyAsrWord[] {
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  return Array.isArray(parsed) ? parsed.filter(isTinyAsrWord) : [];
}

function drainFileNext(
  bridge: TinyAsrWasmBridge,
  fileExports: TinyAsrFileWasmExports,
  filePtr: number,
  totalSec: number,
  onChunk: (chunk: FileWordChunk) => void,
): void {
  for (let jsonPtr = fileExports.tinyasr_file_next(filePtr); jsonPtr !== 0; ) {
    const words = parseWordsJson(bridge.readCString(jsonPtr));
    const positionSec = Math.max(0, fileExports.tinyasr_file_position(filePtr));
    const progress = totalSec > 0 ? Math.min(1, positionSec / totalSec) : 1;
    if (words.length > 0) {
      onChunk({ words, progress, positionSec });
    }
    jsonPtr = fileExports.tinyasr_file_next(filePtr);
  }
}

export function runFileTranscription(input: FileTranscriptionInput): {
  readonly durationSec: number;
  readonly elapsedSec: number;
} {
  const { bridge, fileExports, file, lang, samples, onChunk } = input;
  const modelPtr = bridge.getLoadedModelPtr(file);
  const totalSec = samples.length / TINYASR_TARGET_SAMPLE_RATE;
  const startedAt = performance.now();

  const { result: filePtr, errorText } = bridge.withCString(lang, (langPtr) =>
    bridge.withErrorBuffer((errPtr, errLen) =>
      fileExports.tinyasr_file_new(modelPtr, langPtr, FILE_BEAM_WIDTH, errPtr, errLen),
    ),
  );
  if (!filePtr) {
    throw new Error(errorText || `Could not start file transcription for "${lang}"`);
  }

  try {
    for (let offset = 0; offset < samples.length; offset += FILE_PUSH_CHUNK_SAMPLES) {
      const end = Math.min(offset + FILE_PUSH_CHUNK_SAMPLES, samples.length);
      const slice = samples.subarray(offset, end);
      bridge.withPcm(slice, (pcmPtr) => {
        fileExports.tinyasr_file_push(filePtr, pcmPtr, slice.length);
      });
      drainFileNext(bridge, fileExports, filePtr, totalSec, onChunk);
    }
    fileExports.tinyasr_file_finish(filePtr);
    drainFileNext(bridge, fileExports, filePtr, totalSec, onChunk);
  } finally {
    fileExports.tinyasr_file_free(filePtr);
  }

  const elapsedSec = Math.max(0.01, (performance.now() - startedAt) / 1_000);
  return { durationSec: totalSec, elapsedSec };
}

/** Dò tối đa 4 khung 10 giây liên tiếp để vượt qua đoạn nhạc intro hoặc im lặng đầu file. */
export function detectFileLanguage(
  lidBridge: TinyLidWasmBridge,
  samples: Float32Array,
  candidatesCsv: string,
): DetectedLanguageResult {
  for (let windowIndex = 0; windowIndex < MAX_LID_PROBE_WINDOWS; windowIndex++) {
    const start = windowIndex * LID_WINDOW_SAMPLES;
    if (start >= samples.length) break;
    const end = Math.min(start + LID_WINDOW_SAMPLES, samples.length);
    const slice = samples.subarray(start, end);
    const detected = lidBridge.detect(slice, candidatesCsv);
    if (detected) return detected;
  }
  return { lang: 'en', confidence: 0 };
}
