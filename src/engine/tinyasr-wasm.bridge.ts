import { Pcm16kResampler } from '../domain/pcm-resampler';
import type {
  TinyAsrLanguageCode,
  TinyAsrStreamEvent,
  TinyAsrWord,
  WorkerCommand,
  WorkerEvent,
} from '../domain/tinyasr.types';

const BEAM_WIDTH = 1;
const ERROR_BUFFER_BYTES = 512;

export interface TinyAsrWasmExports {
  readonly memory: WebAssembly.Memory;
  readonly tinyasr_alloc: (bytes: number) => number;
  readonly tinyasr_dealloc: (ptr: number, bytes: number) => void;
  readonly tinyasr_clock: () => number;
  readonly tinyasr_load: (
    modelPtr: number,
    modelLen: number,
    vadPtr: number,
    vadLen: number,
    errPtr: number,
    errLen: number,
  ) => number;
  readonly tinyasr_session_new: (
    modelPtr: number,
    langPtr: number,
    clockFnIndex: number,
    beamWidth: number,
    flags: number,
    errPtr: number,
    errLen: number,
  ) => number;
  readonly tinyasr_session_push: (sessionPtr: number, pcmPtr: number, sampleCount: number) => number;
  readonly tinyasr_session_finish: (sessionPtr: number) => number;
  readonly tinyasr_session_free: (sessionPtr: number) => void;
}

const REQUIRED_EXPORTS = [
  'tinyasr_alloc',
  'tinyasr_dealloc',
  'tinyasr_clock',
  'tinyasr_load',
  'tinyasr_session_new',
  'tinyasr_session_push',
  'tinyasr_session_finish',
  'tinyasr_session_free',
] as const;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function extractTinyAsrExports(raw: WebAssembly.Exports): TinyAsrWasmExports {
  if (!(raw.memory instanceof WebAssembly.Memory)) {
    throw new Error('TinyASR WASM module is missing exported linear memory');
  }
  for (const symbol of REQUIRED_EXPORTS) {
    if (typeof raw[symbol] !== 'function') {
      throw new Error(`TinyASR WASM module is missing export "${symbol}"`);
    }
  }
  return raw as unknown as TinyAsrWasmExports;
}

export function instantiateTinyAsrWasm(wasmBytes: ArrayBuffer): TinyAsrWasmExports {
  const wasmModule = new WebAssembly.Module(wasmBytes);
  const instance = new WebAssembly.Instance(wasmModule, {
    env: { now: () => performance.now() / 1000 },
  });
  return extractTinyAsrExports(instance.exports);
}

function isWord(value: unknown): value is TinyAsrWord {
  return typeof value === 'object' && value !== null && typeof (value as { text?: unknown }).text === 'string';
}

function isStreamEvent(value: unknown): value is TinyAsrStreamEvent {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as { type?: unknown; words?: unknown; open?: unknown; tail?: unknown };
  if (candidate.type === 'commit' || candidate.type === 'replace') {
    return Array.isArray(candidate.words) && candidate.words.every(isWord);
  }
  if (candidate.type === 'partial') {
    return (
      Array.isArray(candidate.open) &&
      candidate.open.every(isWord) &&
      Array.isArray(candidate.tail) &&
      candidate.tail.every(isWord)
    );
  }
  return false;
}

function parseEventsJson(raw: string): TinyAsrStreamEvent[] {
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  return Array.isArray(parsed) ? parsed.filter(isStreamEvent) : [];
}

export class TinyAsrWasmBridge {
  private readonly loadedModels = new Map<string, number>();
  private activeSessionPtr = 0;

  constructor(
    private readonly wasm: TinyAsrWasmExports,
    private readonly vadBytes: Uint8Array,
  ) {}

  loadModel(file: string, buffer: ArrayBuffer): void {
    if (this.loadedModels.has(file)) return;
    const { result: modelPtr, errorText } = this.withBytes(new Uint8Array(buffer), (mPtr, mLen) =>
      this.withBytes(this.vadBytes, (vPtr, vLen) =>
        this.withErrorBuffer((errPtr, errLen) =>
          this.wasm.tinyasr_load(mPtr, mLen, vPtr, vLen, errPtr, errLen),
        ),
      ),
    );
    if (!modelPtr) {
      throw new Error(errorText || `Could not load model "${file}"`);
    }
    this.loadedModels.set(file, modelPtr);
  }

  startSession(file: string, lang: TinyAsrLanguageCode): TinyAsrStreamEvent[] {
    const flushed = this.finishSession();
    const modelPtr = this.loadedModels.get(file);
    if (!modelPtr) throw new Error(`Model "${file}" is not loaded`);

    const { result: sessionPtr, errorText } = this.withCString(lang, (langPtr) =>
      this.withErrorBuffer((errPtr, errLen) =>
        this.wasm.tinyasr_session_new(
          modelPtr,
          langPtr,
          this.wasm.tinyasr_clock(),
          BEAM_WIDTH,
          0,
          errPtr,
          errLen,
        ),
      ),
    );
    if (!sessionPtr) {
      throw new Error(errorText || `Could not start session for "${lang}"`);
    }
    this.activeSessionPtr = sessionPtr;
    return flushed;
  }

  pushSamples(samples: Float32Array): TinyAsrStreamEvent[] {
    if (!this.activeSessionPtr || samples.length === 0) return [];
    const sessionPtr = this.activeSessionPtr;
    return this.withPcm(samples, (pcmPtr) => {
      const jsonPtr = this.wasm.tinyasr_session_push(sessionPtr, pcmPtr, samples.length);
      return parseEventsJson(this.readCString(jsonPtr));
    });
  }

  finishSession(): TinyAsrStreamEvent[] {
    if (!this.activeSessionPtr) return [];
    const sessionPtr = this.activeSessionPtr;
    this.activeSessionPtr = 0;
    try {
      const jsonPtr = this.wasm.tinyasr_session_finish(sessionPtr);
      return parseEventsJson(this.readCString(jsonPtr));
    } finally {
      this.wasm.tinyasr_session_free(sessionPtr);
    }
  }

  private memoryBytes(): Uint8Array {
    return new Uint8Array(this.wasm.memory.buffer);
  }

  private readCString(ptr: number): string {
    if (!ptr) return '';
    const bytes = this.memoryBytes();
    let end = ptr;
    while (end < bytes.length && bytes[end] !== 0) end++;
    return decoder.decode(bytes.subarray(ptr, end));
  }

  private withBytes<T>(data: Uint8Array, fn: (ptr: number, len: number) => T): T {
    const ptr = this.wasm.tinyasr_alloc(data.length);
    this.memoryBytes().set(data, ptr);
    try {
      return fn(ptr, data.length);
    } finally {
      this.wasm.tinyasr_dealloc(ptr, data.length);
    }
  }

  private withCString<T>(value: string, fn: (ptr: number) => T): T {
    return this.withBytes(encoder.encode(`${value}\0`), (ptr) => fn(ptr));
  }

  private withPcm<T>(samples: Float32Array, fn: (ptr: number) => T): T {
    const byteLength = samples.length * Float32Array.BYTES_PER_ELEMENT;
    const ptr = this.wasm.tinyasr_alloc(byteLength);
    new Float32Array(this.wasm.memory.buffer, ptr, samples.length).set(samples);
    try {
      return fn(ptr);
    } finally {
      this.wasm.tinyasr_dealloc(ptr, byteLength);
    }
  }

  private withErrorBuffer(fn: (errPtr: number, errLen: number) => number): {
    result: number;
    errorText: string;
  } {
    const errPtr = this.wasm.tinyasr_alloc(ERROR_BUFFER_BYTES);
    this.memoryBytes()[errPtr] = 0;
    try {
      const result = fn(errPtr, ERROR_BUFFER_BYTES);
      return { result, errorText: this.readCString(errPtr) };
    } finally {
      this.wasm.tinyasr_dealloc(errPtr, ERROR_BUFFER_BYTES);
    }
  }
}

export class TinyAsrWorkerController {
  private bridge: TinyAsrWasmBridge | null = null;
  private resampler: Pcm16kResampler | null = null;

  constructor(
    private readonly emit: (event: WorkerEvent) => void,
    private readonly createExports: (wasmBytes: ArrayBuffer) => TinyAsrWasmExports = instantiateTinyAsrWasm,
  ) {}

  handleCommand(command: WorkerCommand): void {
    try {
      this.dispatch(command);
    } catch (error: unknown) {
      this.emit({ type: 'error', message: error instanceof Error ? error.message : String(error) });
    }
  }

  private dispatch(command: WorkerCommand): void {
    switch (command.type) {
      case 'init':
        this.bridge = new TinyAsrWasmBridge(this.createExports(command.wasm), new Uint8Array(command.vad));
        this.emit({ type: 'ready' });
        return;
      case 'model':
        this.requireBridge().loadModel(command.file, command.buffer);
        this.emit({ type: 'loaded', file: command.file });
        return;
      case 'start': {
        const bridge = this.requireBridge();
        this.resampler = new Pcm16kResampler(command.inputSampleRate);
        this.emitEvents(bridge.startSession(command.file, command.lang));
        this.emit({ type: 'started', file: command.file, lang: command.lang });
        return;
      }
      case 'audio':
        this.handleAudio(command.samples);
        return;
      case 'stop':
        this.handleStop();
        return;
    }
  }

  private handleAudio(samples: Float32Array): void {
    if (!this.bridge || !this.resampler) return;
    for (const chunk of this.resampler.push(samples)) {
      this.emitEvents(this.bridge.pushSamples(chunk));
    }
  }

  private handleStop(): void {
    if (!this.bridge) {
      this.emit({ type: 'stopped' });
      return;
    }
    if (this.resampler) {
      const tail = this.resampler.flush();
      if (tail) this.emitEvents(this.bridge.pushSamples(tail));
      this.resampler = null;
    }
    this.emitEvents(this.bridge.finishSession());
    this.emit({ type: 'stopped' });
  }

  private requireBridge(): TinyAsrWasmBridge {
    if (!this.bridge) throw new Error('TinyASR worker is not initialized');
    return this.bridge;
  }

  private emitEvents(events: readonly TinyAsrStreamEvent[]): void {
    if (events.length > 0) this.emit({ type: 'events', events });
  }
}
