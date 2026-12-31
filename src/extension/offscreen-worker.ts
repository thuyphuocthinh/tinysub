import type { DownloadListener } from '../domain/download-progress';
import { SessionError } from '../domain/session-error';
import {
  getLanguagePack,
  type TinyAsrLanguageCode,
  type TinyAsrStreamEvent,
  type WorkerCommand,
  type WorkerEvent,
} from '../domain/tinyasr.types';
import {
  loadLanguageModelBuffer,
  loadLidModelBuffer,
  loadRuntimeBuffers,
} from '../engine/asset-cache';

interface PendingWaiter {
  readonly resolve: () => void;
  readonly reject: (err: Error) => void;
}

export interface WorkerClientCallbacks {
  readonly onDetectedLang: (lang: TinyAsrLanguageCode) => void;
  readonly onAsrEvents: (events: readonly TinyAsrStreamEvent[]) => void;
  readonly onFatalError: (message: string) => void;
}

async function loadAsset<T>(signal: AbortSignal, load: () => Promise<T>): Promise<T> {
  try {
    return await load();
  } catch (error: unknown) {
    if (signal.aborted) throw error;
    throw new SessionError('download_failed', error);
  }
}

function awaitWithAbort(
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

export class OffscreenWorkerClient {
  private worker: Worker | null = null;
  private workerReady = false;
  private lidLoaded = false;
  /** Lệnh dừng chưa được worker xác nhận: sự kiện tới lúc này là của lần nhận diện cũ. */
  private pendingStops = 0;
  private readonly loadedModels = new Set<string>();
  private pendingReady: PendingWaiter | null = null;
  private pendingLid: PendingWaiter | null = null;
  private pendingModel: (PendingWaiter & { readonly file: string }) | null = null;

  constructor(private readonly callbacks: WorkerClientCallbacks) {}

  post(command: WorkerCommand, transfer: Transferable[] = []): void {
    if (!this.worker) return;
    if (command.type === 'stop') this.pendingStops += 1;
    this.worker.postMessage(command, transfer);
  }

  async ensureWorker(signal: AbortSignal, onDownload?: DownloadListener): Promise<void> {
    if (this.workerReady && this.worker) return;
    this.discardWorker();
    const runtime = await loadAsset(signal, () => loadRuntimeBuffers(signal, onDownload));
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError');

    const worker = new Worker(chrome.runtime.getURL('tinyasr-worker.js'), { type: 'module' });
    worker.onmessage = (event: MessageEvent<WorkerEvent>) => this.handleEvent(event.data);
    worker.onerror = (event: ErrorEvent) => {
      this.handleEvent({ type: 'error', message: event.message || 'Audio worker crashed' });
    };
    this.worker = worker;

    await awaitWithAbort(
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
        if (!this.workerReady) this.discardWorker();
      },
    );
  }

  async ensureLidModel(signal: AbortSignal, onDownload?: DownloadListener): Promise<void> {
    if (this.lidLoaded) return;
    const buffer = await loadAsset(signal, () => loadLidModelBuffer(signal, onDownload));
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError');

    await awaitWithAbort(
      signal,
      (resolve, reject) => {
        this.pendingLid = { resolve, reject };
        this.post({ type: 'lid_model', buffer }, [buffer]);
      },
      () => {
        this.pendingLid = null;
      },
    );
  }

  async ensureModel(
    lang: TinyAsrLanguageCode,
    signal: AbortSignal,
    onDownload?: DownloadListener,
  ): Promise<void> {
    const pack = getLanguagePack(lang);
    if (this.loadedModels.has(pack.file)) return;
    const buffer = await loadAsset(signal, () => loadLanguageModelBuffer(pack, signal, onDownload));
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError');

    await awaitWithAbort(
      signal,
      (resolve, reject) => {
        this.pendingModel = { file: pack.file, resolve, reject };
        this.post({ type: 'model', file: pack.file, buffer }, [buffer]);
      },
      () => {
        this.pendingModel = null;
      },
    );
  }

  /** Worker lỗi không dùng lại được: lần Thử lại phải tạo worker mới. */
  private discardWorker(): void {
    this.worker?.terminate();
    this.worker = null;
    this.workerReady = false;
    this.lidLoaded = false;
    this.loadedModels.clear();
    this.pendingStops = 0;
  }

  private rejectPending(error: Error): void {
    this.pendingReady?.reject(error);
    this.pendingReady = null;
    this.pendingLid?.reject(error);
    this.pendingLid = null;
    this.pendingModel?.reject(error);
    this.pendingModel = null;
  }

  private handleEvent(event: WorkerEvent): void {
    if (event.type === 'ready') {
      this.workerReady = true;
      this.pendingReady?.resolve();
      this.pendingReady = null;
      return;
    }
    if (event.type === 'lid_loaded') {
      this.lidLoaded = true;
      this.pendingLid?.resolve();
      this.pendingLid = null;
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
    if (event.type === 'stopped') {
      this.pendingStops = Math.max(0, this.pendingStops - 1);
      return;
    }
    if (event.type === 'detected_lang') {
      if (this.pendingStops > 0) return;
      this.callbacks.onDetectedLang(event.lang);
      return;
    }
    if (event.type === 'events') {
      if (this.pendingStops > 0) return;
      this.callbacks.onAsrEvents(event.events);
      return;
    }
    if (event.type === 'error') {
      this.discardWorker();
      this.rejectPending(new Error(event.message));
      this.callbacks.onFatalError(event.message);
    }
  }
}
