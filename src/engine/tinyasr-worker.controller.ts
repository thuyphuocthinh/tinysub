import { AudioClock } from '../domain/audio-clock';
import { Pcm16kResampler } from '../domain/pcm-resampler';
import { QuietSpeechBooster } from '../domain/quiet-speech-booster';
import {
  TINYASR_TARGET_SAMPLE_RATE,
  type TinyAsrStreamEvent,
  type WorkerCommand,
  type WorkerEvent,
} from '../domain/tinyasr.types';
import { type CapturedChunk, LidAudioBuffer } from './lid-audio-buffer';
import { LiveRecognizer } from './live-recognizer';
import {
  detectFileLanguage,
  extractTinyAsrFileExports,
  runFileTranscription,
  type TinyAsrFileWasmExports,
} from './tinyasr-file.bridge';
import { extractTinyLidExports, TinyLidWasmBridge } from './tinylid-wasm.bridge';
import {
  instantiateTinyAsrWasm,
  TinyAsrWasmBridge,
  type TinyAsrWasmExports,
} from './tinyasr-wasm.bridge';

export class TinyAsrWorkerController {
  private bridge: TinyAsrWasmBridge | null = null;
  private recognizer: LiveRecognizer | null = null;
  private fileExports: TinyAsrFileWasmExports | null = null;
  private lidBridge: TinyLidWasmBridge | null = null;
  private vadBytes: Uint8Array | null = null;
  private resampler: Pcm16kResampler | null = null;
  private booster = new QuietSpeechBooster();
  private lidBuffer: LidAudioBuffer | null = null;
  private replayChunks: readonly CapturedChunk[] = [];
  /** Chỉ có khi đang nhận diện trực tiếp. */
  private clock: AudioClock | null = null;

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
        this.handleInit(command.wasm, command.vad);
        return;
      case 'lid_model':
        if (!this.lidBridge || !this.vadBytes) throw new Error('TinyLID is not available');
        this.lidBridge.load(command.buffer, this.vadBytes);
        this.emit({ type: 'lid_loaded' });
        return;
      case 'detect_start':
        if (!this.lidBridge?.isLoaded()) throw new Error('TinyLID model is not loaded');
        this.resampler = new Pcm16kResampler(command.inputSampleRate);
        this.booster = new QuietSpeechBooster();
        this.lidBuffer = new LidAudioBuffer(command.candidates);
        this.replayChunks = [];
        return;
      case 'detect_file_lang':
        this.handleDetectFileLang(command.samples, command.candidates);
        return;
      case 'model':
        this.requireBridge().loadModel(command.file, command.buffer);
        this.emit({ type: 'loaded', file: command.file });
        return;
      case 'start':
        this.handleStart(command);
        return;
      case 'transcribe_file':
        this.handleTranscribeFile(command);
        return;
      case 'audio':
        this.handleAudio(command.samples, command.capturedAt);
        return;
      case 'stop':
        this.handleStop();
        return;
    }
  }

  private handleInit(wasm: ArrayBuffer, vad: ArrayBuffer): void {
    const rawExports = this.createExports(wasm);
    const asWebAssemblyExports = rawExports as unknown as WebAssembly.Exports;
    this.vadBytes = new Uint8Array(vad);
    this.bridge = new TinyAsrWasmBridge(rawExports, this.vadBytes);
    this.recognizer = new LiveRecognizer(this.bridge);
    this.fileExports = extractTinyAsrFileExports(asWebAssemblyExports);
    const lidExports = extractTinyLidExports(asWebAssemblyExports);
    this.lidBridge = lidExports ? new TinyLidWasmBridge(lidExports) : null;
    this.emit({ type: 'ready' });
  }

  private handleDetectFileLang(samples: Float32Array, candidates: string): void {
    if (!this.lidBridge?.isLoaded()) throw new Error('TinyLID model is not loaded');
    const result = detectFileLanguage(this.lidBridge, samples, candidates);
    this.emit({ type: 'detected_lang', lang: result.lang, confidence: result.confidence });
  }

  private handleTranscribeFile(command: Extract<WorkerCommand, { type: 'transcribe_file' }>): void {
    const bridge = this.requireBridge();
    if (!this.fileExports) throw new Error('TinyASR file transcription is not available');

    const { durationSec, elapsedSec } = runFileTranscription({
      bridge,
      fileExports: this.fileExports,
      file: command.file,
      lang: command.lang,
      samples: command.samples,
      onChunk: (chunk) => {
        this.emit({
          type: 'file_words',
          words: chunk.words,
          progress: chunk.progress,
          positionSec: chunk.positionSec,
        });
      },
    });
    this.emit({ type: 'file_done', lang: command.lang, durationSec, elapsedSec });
  }

  private handleStart(command: Extract<WorkerCommand, { type: 'start' }>): void {
    if (!this.recognizer) throw new Error('TinyASR worker is not initialized');
    this.lidBuffer = null;
    this.resampler = new Pcm16kResampler(command.inputSampleRate);
    // Vừa đoán xong ngôn ngữ thì vẫn là âm thanh đó, giữ nguyên mức đang tăng.
    if (!command.replayBuffered) this.booster = new QuietSpeechBooster();
    this.emitEvents(this.recognizer.start(command.file, command.lang));
    this.clock = new AudioClock();
    this.emit({ type: 'started', file: command.file, lang: command.lang });
    if (command.replayBuffered) {
      for (const chunk of this.replayChunks) this.recognize(chunk);
      this.replayChunks = [];
    }
  }

  private recognize({ samples, capturedAt }: CapturedChunk): void {
    // Gói ngôn ngữ còn đang tải: bộ nhận diện chưa nghe được đoạn này.
    if (!this.recognizer || !this.clock) return;
    this.clock.advance(samples.length / TINYASR_TARGET_SAMPLE_RATE, capturedAt);
    this.emitEvents(this.recognizer.push(samples));
  }

  private handleAudio(samples: Float32Array, capturedAt: number): void {
    if (!this.resampler) return;
    const chunks = this.resampler.push(samples).map((chunk) => this.booster.process(chunk));
    if (this.lidBuffer && this.lidBridge) {
      for (const chunk of chunks) this.lidBuffer.push(chunk, capturedAt);
      if (this.lidBuffer.shouldProbe()) {
        const result = this.lidBridge.detect(this.lidBuffer.snapshot(), this.lidBuffer.candidatesCsv);
        if (result && this.lidBuffer.isConfidentEnough(result.confidence)) {
          this.replayChunks = this.lidBuffer.takeChunks();
          this.lidBuffer = null;
          this.emit({ type: 'detected_lang', lang: result.lang, confidence: result.confidence });
        }
      }
      return;
    }
    for (const chunk of chunks) {
      this.recognize({ samples: chunk, capturedAt });
    }
  }

  private handleStop(): void {
    this.lidBuffer = null;
    this.replayChunks = [];
    if (!this.recognizer) {
      this.emit({ type: 'stopped' });
      return;
    }
    if (this.resampler) {
      const tail = this.resampler.flush();
      if (tail) this.emitEvents(this.recognizer.push(this.booster.process(tail)));
      this.resampler = null;
    }
    this.emitEvents(this.recognizer.finish());
    this.clock = null;
    this.emit({ type: 'stopped' });
  }

  private requireBridge(): TinyAsrWasmBridge {
    if (!this.bridge) throw new Error('TinyASR worker is not initialized');
    return this.bridge;
  }

  private emitEvents(events: readonly TinyAsrStreamEvent[]): void {
    if (events.length === 0) return;
    this.emit({ type: 'events', events: this.clock?.stamp(events) ?? events });
  }
}
