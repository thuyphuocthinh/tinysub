import { resolveSupportedLidLanguage } from '../domain/translation-policy';
import type { TinyAsrLanguageCode } from '../domain/tinyasr.types';

const LANG_OUT_BUFFER_BYTES = 32;
const FLOAT32_BYTES = Float32Array.BYTES_PER_ELEMENT;

export interface TinyLidWasmExports {
  readonly memory: WebAssembly.Memory;
  readonly tinylid_alloc: (len: number) => number;
  readonly tinylid_dealloc: (ptr: number, len: number) => void;
  readonly tinylid_load: (modelPtr: number, modelLen: number) => number;
  readonly tinylid_free: (modelPtr: number) => void;
  readonly tinylid_set_vad: (modelPtr: number, vadPtr: number, vadLen: number) => number;
  readonly tinylid_detect: (
    modelPtr: number,
    pcmPtr: number,
    sampleCount: number,
    candidatesPtr: number,
    langOutPtr: number,
    langLen: number,
    probOutPtr: number,
  ) => number;
}

export interface DetectedLanguageResult {
  readonly lang: TinyAsrLanguageCode;
  readonly confidence: number;
}

const REQUIRED_LID_EXPORTS = [
  'tinylid_alloc',
  'tinylid_dealloc',
  'tinylid_load',
  'tinylid_free',
  'tinylid_set_vad',
  'tinylid_detect',
] as const;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function extractTinyLidExports(raw: WebAssembly.Exports): TinyLidWasmExports | null {
  if (!(raw.memory instanceof WebAssembly.Memory)) return null;
  for (const symbol of REQUIRED_LID_EXPORTS) {
    if (typeof raw[symbol] !== 'function') return null;
  }
  return raw as unknown as TinyLidWasmExports;
}

export class TinyLidWasmBridge {
  private modelPtr = 0;

  constructor(private readonly wasm: TinyLidWasmExports) {}

  isLoaded(): boolean {
    return this.modelPtr !== 0;
  }

  load(modelBuffer: ArrayBuffer, vadBytes: Uint8Array): void {
    if (this.modelPtr !== 0) return;

    const modelPtr = this.withBytes(new Uint8Array(modelBuffer), (ptr, len) =>
      this.wasm.tinylid_load(ptr, len),
    );
    if (!modelPtr) {
      throw new Error('Could not initialize TinyLID model');
    }

    const vadStatus = this.withBytes(vadBytes, (ptr, len) =>
      this.wasm.tinylid_set_vad(modelPtr, ptr, len),
    );
    if (vadStatus !== 0) {
      this.wasm.tinylid_free(modelPtr);
      throw new Error('Could not bind Silero VAD to TinyLID');
    }
    this.modelPtr = modelPtr;
  }

  detect(pcm16k: Float32Array, candidatesCsv: string): DetectedLanguageResult | null {
    if (!this.modelPtr || pcm16k.length === 0) return null;

    const pcmBytes = pcm16k.length * FLOAT32_BYTES;
    const candBytes = encoder.encode(`${candidatesCsv}\0`);
    const pcmPtr = this.wasm.tinylid_alloc(pcmBytes);
    const candPtr = this.wasm.tinylid_alloc(candBytes.length);
    const langPtr = this.wasm.tinylid_alloc(LANG_OUT_BUFFER_BYTES);
    const probPtr = this.wasm.tinylid_alloc(FLOAT32_BYTES);

    try {
      new Float32Array(this.wasm.memory.buffer, pcmPtr, pcm16k.length).set(pcm16k);
      this.memoryBytes().set(candBytes, candPtr);
      this.memoryBytes()[langPtr] = 0;
      new Float32Array(this.wasm.memory.buffer, probPtr, 1)[0] = 0;

      const status = this.wasm.tinylid_detect(
        this.modelPtr,
        pcmPtr,
        pcm16k.length,
        candPtr,
        langPtr,
        LANG_OUT_BUFFER_BYTES,
        probPtr,
      );
      if (status < 0) throw new Error('TinyLID detection failed');
      if (status === 0) return null;

      const rawLang = this.readCString(langPtr);
      const lang = resolveSupportedLidLanguage(rawLang);
      if (!lang) return null;

      const confidence = new Float32Array(this.wasm.memory.buffer, probPtr, 1)[0] ?? 0;
      return { lang, confidence };
    } finally {
      this.wasm.tinylid_dealloc(probPtr, FLOAT32_BYTES);
      this.wasm.tinylid_dealloc(langPtr, LANG_OUT_BUFFER_BYTES);
      this.wasm.tinylid_dealloc(candPtr, candBytes.length);
      this.wasm.tinylid_dealloc(pcmPtr, pcmBytes);
    }
  }

  free(): void {
    if (!this.modelPtr) return;
    const ptr = this.modelPtr;
    this.modelPtr = 0;
    this.wasm.tinylid_free(ptr);
  }

  private memoryBytes(): Uint8Array {
    return new Uint8Array(this.wasm.memory.buffer);
  }

  private readCString(ptr: number): string {
    const bytes = this.memoryBytes();
    let end = ptr;
    while (end < bytes.length && bytes[end] !== 0) end++;
    return decoder.decode(bytes.subarray(ptr, end));
  }

  private withBytes<T>(data: Uint8Array, fn: (ptr: number, len: number) => T): T {
    const ptr = this.wasm.tinylid_alloc(data.length);
    this.memoryBytes().set(data, ptr);
    try {
      return fn(ptr, data.length);
    } finally {
      this.wasm.tinylid_dealloc(ptr, data.length);
    }
  }
}
