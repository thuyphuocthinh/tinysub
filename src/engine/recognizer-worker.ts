/** Các bước chuẩn bị một bộ nhận diện chạy riêng, không đụng tới phụ đề trực tiếp. */
import { getLanguagePack, type TinyAsrLanguageCode, type WorkerCommand, type WorkerEvent } from '../domain/tinyasr.types';
import { loadLanguageModelBuffer, loadRuntimeBuffers } from './asset-cache';

export function createRecognizerWorker(): Worker {
  return new Worker(chrome.runtime.getURL('tinyasr-worker.js'), { type: 'module' });
}

export function waitForWorkerEvent<T extends WorkerEvent['type']>(
  worker: Worker,
  expectedType: T,
  signal: AbortSignal,
  onInterim?: (event: WorkerEvent) => void,
): Promise<Extract<WorkerEvent, { type: T }>> {
  return new Promise((resolve, reject) => {
    const cleanup = (): void => {
      worker.removeEventListener('message', handleMessage);
      worker.removeEventListener('error', handleError);
      signal.removeEventListener('abort', handleAbort);
    };
    const handleAbort = (): void => {
      cleanup();
      reject(new DOMException('Aborted', 'AbortError'));
    };
    const handleError = (event: ErrorEvent): void => {
      cleanup();
      reject(new Error(event.message || 'Worker error'));
    };
    const handleMessage = (event: MessageEvent<WorkerEvent>): void => {
      const data = event.data;
      if (data.type === 'error') {
        cleanup();
        reject(new Error(data.message));
        return;
      }
      if (data.type === expectedType) {
        cleanup();
        resolve(data as Extract<WorkerEvent, { type: T }>);
        return;
      }
      onInterim?.(data);
    };

    if (signal.aborted) {
      handleAbort();
      return;
    }
    worker.addEventListener('message', handleMessage);
    worker.addEventListener('error', handleError);
    signal.addEventListener('abort', handleAbort, { once: true });
  });
}

export async function startRecognizer(worker: Worker, signal: AbortSignal): Promise<void> {
  const { wasm, vad } = await loadRuntimeBuffers(signal);
  const ready = waitForWorkerEvent(worker, 'ready', signal);
  worker.postMessage({ type: 'init', wasm, vad } satisfies WorkerCommand, [wasm, vad]);
  await ready;
}

export async function loadRecognizerLanguage(
  worker: Worker,
  lang: TinyAsrLanguageCode,
  signal: AbortSignal,
): Promise<void> {
  const pack = getLanguagePack(lang);
  const buffer = await loadLanguageModelBuffer(pack, signal);
  const loaded = waitForWorkerEvent(worker, 'loaded', signal);
  worker.postMessage({ type: 'model', file: pack.file, buffer } satisfies WorkerCommand, [buffer]);
  await loaded;
}
