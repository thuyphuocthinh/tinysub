import { extractCommittedChunk } from '../domain/cue-builder';
import {
  applyStreamEvents,
  buildSubtitleDisplay,
  EMPTY_LIVE_TRANSCRIPT,
  type LiveTranscriptState,
} from '../domain/transcript.store';
import {
  getLanguagePack,
  type RuntimeMessage,
  type SubtitleSessionStatus,
  type TinyAsrLanguageCode,
  type WorkerCommand,
  type WorkerEvent,
} from '../domain/tinyasr.types';
import { loadLanguageModelBuffer, loadRuntimeBuffers } from '../engine/asset-cache';

const WORKLET_PROCESSOR_NAME = 'tinysub-passthrough-processor';

interface ChromeTabAudioConstraint {
  readonly mandatory: {
    readonly chromeMediaSource: 'tab';
    readonly chromeMediaSourceId: string;
  };
}

interface ActiveCapture {
  readonly tabId: number;
  readonly close: () => void;
}

class OffscreenSubtitleRunner {
  private worker: Worker | null = null;
  private workerReady = false;
  private readonly loadedModels = new Set<string>();
  private capture: ActiveCapture | null = null;
  private abortController: AbortController | null = null;
  private transcript: LiveTranscriptState = EMPTY_LIVE_TRANSCRIPT;
  private activeTabId: number | null = null;
  private pendingReady: { resolve: () => void; reject: (err: Error) => void } | null = null;
  private pendingModel: { file: string; resolve: () => void; reject: (err: Error) => void } | null =
    null;

  async start(tabId: number, streamId: string, lang: TinyAsrLanguageCode): Promise<void> {
    this.stop();
    const controller = new AbortController();
    this.abortController = controller;
    this.activeTabId = tabId;
    this.transcript = EMPTY_LIVE_TRANSCRIPT;
    this.notifyStatus(tabId, 'loading');

    try {
      await this.ensureWorker(controller.signal);
      const pack = getLanguagePack(lang);
      await this.ensureModel(pack.code, controller.signal);
      if (controller.signal.aborted) return;

      const capture = await this.openTabAudio(tabId, streamId);
      if (controller.signal.aborted) {
        capture.close();
        return;
      }

      this.capture = capture;
      this.postWorker({
        type: 'start',
        file: pack.file,
        lang: pack.code,
        inputSampleRate: capture.sampleRate,
      });
      this.notifyStatus(tabId, 'listening');
    } catch (error: unknown) {
      if (controller.signal.aborted) return;
      this.cleanupCaptureOnly();
      const message =
        error instanceof Error ? error.message : 'Không thể khởi động nhận diện giọng nói.';
      this.notifyStatus(tabId, 'error', message);
    }
  }

  stop(): void {
    this.abortController?.abort();
    this.abortController = null;
    this.cleanupCaptureOnly();
    this.activeTabId = null;
    this.transcript = EMPTY_LIVE_TRANSCRIPT;
    this.postWorker({ type: 'stop' });
  }

  private cleanupCaptureOnly(): void {
    this.capture?.close();
    this.capture = null;
  }

  private postWorker(command: WorkerCommand, transfer: Transferable[] = []): void {
    this.worker?.postMessage(command, transfer);
  }

  private sendRuntime(msg: RuntimeMessage): void {
    void chrome.runtime.sendMessage(msg).catch((error: unknown) => {
      console.warn('TinySub message relay warning:', error);
    });
  }

  private notifyStatus(tabId: number, status: SubtitleSessionStatus, errorMessage?: string): void {
    this.sendRuntime({
      target: 'background',
      type: 'OFFSCREEN_STATUS',
      tabId,
      status,
      errorMessage: errorMessage ?? null,
    });
  }

  private async ensureWorker(signal: AbortSignal): Promise<void> {
    if (this.workerReady && this.worker) return;
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    const runtime = await loadRuntimeBuffers(signal);
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError');

    const worker = new Worker(chrome.runtime.getURL('tinyasr-worker.js'), { type: 'module' });
    worker.onmessage = (event: MessageEvent<WorkerEvent>) => this.onWorkerEvent(event.data);
    worker.onerror = (event: ErrorEvent) => {
      this.onWorkerEvent({ type: 'error', message: event.message || 'Audio worker crashed' });
    };
    this.worker = worker;

    await this.awaitWithAbort(
      signal,
      (resolve, reject) => {
        this.pendingReady = { resolve, reject };
        worker.postMessage(
          { type: 'init', wasm: runtime.wasm, vad: runtime.vad } satisfies WorkerCommand,
          [runtime.wasm, runtime.vad],
        );
      },
      () => {
        this.pendingReady = null;
        if (!this.workerReady && this.worker) {
          this.worker.terminate();
          this.worker = null;
        }
      },
    );
  }

  private async ensureModel(lang: TinyAsrLanguageCode, signal: AbortSignal): Promise<void> {
    const pack = getLanguagePack(lang);
    if (this.loadedModels.has(pack.file)) return;
    const buffer = await loadLanguageModelBuffer(pack, signal);
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError');

    await this.awaitWithAbort(
      signal,
      (resolve, reject) => {
        this.pendingModel = { file: pack.file, resolve, reject };
        this.postWorker({ type: 'model', file: pack.file, buffer }, [buffer]);
      },
      () => {
        this.pendingModel = null;
      },
    );
  }

  private async openTabAudio(
    tabId: number,
    streamId: string,
  ): Promise<ActiveCapture & { readonly sampleRate: number }> {
    const audioConstraint: ChromeTabAudioConstraint = {
      mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: streamId },
    };
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: audioConstraint as unknown as MediaTrackConstraints,
      video: false,
    });

    const audioContext = new AudioContext();
    await audioContext.audioWorklet.addModule(chrome.runtime.getURL('pcm-passthrough.worklet.js'));

    const source = audioContext.createMediaStreamSource(stream);
    const workletNode = new AudioWorkletNode(audioContext, WORKLET_PROCESSOR_NAME);

    // Crucial: connect back to destination so the user keeps hearing tab audio!
    source.connect(audioContext.destination);
    source.connect(workletNode);

    workletNode.port.onmessage = (event: MessageEvent<Float32Array>) => {
      this.postWorker({ type: 'audio', samples: event.data }, [event.data.buffer]);
    };

    if (audioContext.state === 'suspended') {
      await audioContext.resume();
    }

    let closed = false;
    return {
      tabId,
      sampleRate: audioContext.sampleRate,
      close: () => {
        if (closed) return;
        closed = true;
        workletNode.port.onmessage = null;
        workletNode.disconnect();
        source.disconnect();
        stream.getTracks().forEach((track) => track.stop());
        void audioContext.close().catch((error: unknown) => {
          console.warn('TinySub AudioContext close warning:', error);
        });
      },
    };
  }

  private onWorkerEvent(event: WorkerEvent): void {
    if (event.type === 'ready') {
      this.workerReady = true;
      this.pendingReady?.resolve();
      this.pendingReady = null;
      return;
    }
    if (event.type === 'loaded') {
      this.loadedModels.add(event.file);
      if (this.pendingModel?.file === event.file) {
        this.pendingModel.resolve();
        this.pendingModel = null;
      }
      return;
    }
    if (event.type === 'events' && this.activeTabId !== null) {
      this.transcript = applyStreamEvents(this.transcript, event.events);
      this.sendRuntime({
        target: 'background',
        type: 'OFFSCREEN_SUBTITLE',
        tabId: this.activeTabId,
        payload: buildSubtitleDisplay(this.transcript),
        committedChunk: extractCommittedChunk(event.events),
      });
      return;
    }
    if (event.type === 'error') {
      const err = new Error(event.message);
      this.pendingReady?.reject(err);
      this.pendingReady = null;
      this.pendingModel?.reject(err);
      this.pendingModel = null;
      if (this.activeTabId !== null) {
        const tabId = this.activeTabId;
        this.stop();
        this.notifyStatus(tabId, 'error', 'Không thể xử lý âm thanh lúc này.');
      }
    }
  }

  private awaitWithAbort(
    signal: AbortSignal,
    register: (resolve: () => void, reject: (err: Error) => void) => void,
    onAbort: () => void,
  ): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const handleAbort = () => {
        onAbort();
        reject(new DOMException('Aborted', 'AbortError'));
      };
      signal.addEventListener('abort', handleAbort, { once: true });
      register(
        () => {
          signal.removeEventListener('abort', handleAbort);
          resolve();
        },
        (err) => {
          signal.removeEventListener('abort', handleAbort);
          reject(err);
        },
      );
    });
  }
}

const runner = new OffscreenSubtitleRunner();

chrome.runtime.onMessage.addListener((message: RuntimeMessage, _sender, sendResponse) => {
  if (!message || message.target !== 'offscreen') return false;
  if (message.type === 'OFFSCREEN_START') {
    void runner.start(message.tabId, message.streamId, message.lang);
    sendResponse({ ok: true });
    return false;
  }
  if (message.type === 'OFFSCREEN_STOP') {
    runner.stop();
    sendResponse({ ok: true });
    return false;
  }
  return false;
});
