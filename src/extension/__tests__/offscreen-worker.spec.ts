import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WorkerCommand, WorkerEvent } from '../../domain/tinyasr.types';

vi.mock('../../engine/asset-cache', () => ({
  loadRuntimeBuffers: async () => ({ wasm: new ArrayBuffer(1), vad: new ArrayBuffer(1) }),
  loadLidModelBuffer: async () => new ArrayBuffer(1),
  loadLanguageModelBuffer: async () => {
    throw new Error('HTTP 503');
  },
}));

import { OffscreenWorkerClient } from '../offscreen-worker';

const workers: FakeWorker[] = [];
class FakeWorker {
  onmessage: ((event: { data: WorkerEvent }) => void) | null = null;
  onerror: unknown = null;
  terminate = vi.fn();
  constructor() {
    workers.push(this);
  }
  postMessage(command: WorkerCommand): void {
    if (command.type === 'init') queueMicrotask(() => this.emit({ type: 'ready' }));
  }
  emit(event: WorkerEvent): void {
    this.onmessage?.({ data: event });
  }
}

describe('extension/offscreen-worker', () => {
  const signal = new AbortController().signal;
  const callbacks = { onDetectedLang: vi.fn(), onAsrEvents: vi.fn(), onFatalError: vi.fn() };
  const setup = async () => {
    workers.length = 0;
    vi.clearAllMocks();
    vi.stubGlobal('Worker', FakeWorker);
    vi.stubGlobal('chrome', { runtime: { getURL: (path: string) => path } });
    const client = new OffscreenWorkerClient(callbacks);
    await client.ensureWorker(signal);
    return client;
  };
  afterEach(() => vi.unstubAllGlobals());

  it('ignores results of the previous language until the worker confirms the stop', async () => {
    const client = await setup();
    const worker = workers[0];
    client.post({ type: 'stop' });
    worker?.emit({ type: 'events', events: [] });
    worker?.emit({ type: 'detected_lang', lang: 'en', confidence: 1 });
    expect(callbacks.onAsrEvents).not.toHaveBeenCalled();
    expect(callbacks.onDetectedLang).not.toHaveBeenCalled();
    worker?.emit({ type: 'stopped' });
    worker?.emit({ type: 'events', events: [] });
    expect(callbacks.onAsrEvents).toHaveBeenCalledTimes(1);
  });

  it('classifies download failures', async () => {
    const client = await setup();
    await expect(client.ensureModel('en', signal)).rejects.toMatchObject({ code: 'download_failed' });
  });

  it('starts a fresh worker after a crash so that retry can work', async () => {
    const client = await setup();
    workers[0]?.emit({ type: 'error', message: 'boom' });
    expect(callbacks.onFatalError).toHaveBeenCalledWith('boom');
    expect(workers[0]?.terminate).toHaveBeenCalled();
    await client.ensureWorker(signal);
    expect(workers).toHaveLength(2);
  });
});
