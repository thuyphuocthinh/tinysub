import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionError } from '../../domain/session-error';
import type { DownloadProgress, RuntimeMessage, WorkerCommand } from '../../domain/tinyasr.types';
import type { WorkerClientCallbacks } from '../offscreen-worker';

const fake = vi.hoisted(() => ({
  posted: [] as unknown[],
  callbacks: null as unknown,
  ensureWorker: vi.fn(async () => undefined),
  ensureLidModel: vi.fn(async () => undefined),
  ensureModel: vi.fn(async () => undefined),
  openCapture: vi.fn(),
  closeCapture: vi.fn(),
}));

vi.mock('../offscreen-worker', () => ({
  OffscreenWorkerClient: class {
    constructor(callbacks: unknown) {
      fake.callbacks = callbacks;
    }
    post = (command: unknown) => fake.posted.push(command);
    ensureWorker = fake.ensureWorker;
    ensureLidModel = fake.ensureLidModel;
    ensureModel = fake.ensureModel;
  },
}));
vi.mock('../offscreen-audio', () => ({ openTabAudioCapture: fake.openCapture }));

import { OffscreenSubtitleRunner } from '../offscreen-runner';

const START = { tabId: 7, streamId: 's', lang: 'en', translateTo: 'off', translationMode: 'fast' } as const;

const describeDownload = (download: DownloadProgress | null | undefined) => {
  if (!download) return 'none';
  return download.ratio === null ? null : Number(download.ratio.toFixed(3));
};

describe('extension/offscreen-runner', () => {
  const sent: RuntimeMessage[] = [];
  const statuses = () =>
    sent.flatMap((item) => (item.type === 'OFFSCREEN_STATUS' ? [`${item.status}:${item.detectedLang}`] : []));
  const started = () =>
    (fake.posted as WorkerCommand[]).flatMap((item) => (item.type === 'start' ? [item.lang] : []));

  beforeEach(() => {
    vi.clearAllMocks();
    fake.posted.length = 0;
    sent.length = 0;
    fake.ensureModel.mockImplementation(async () => undefined);
    fake.openCapture.mockResolvedValue({ tabId: 7, sampleRate: 48_000, close: fake.closeCapture });
    vi.stubGlobal('chrome', {
      runtime: { sendMessage: async (message: RuntimeMessage) => void sent.push(message) },
    });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('opens the audio before downloading models, because the stream id expires', async () => {
    const runner = new OffscreenSubtitleRunner();
    await runner.start(START);
    const [capture] = fake.openCapture.mock.invocationCallOrder;
    const [worker] = fake.ensureWorker.mock.invocationCallOrder;
    expect(capture).toBeLessThan(worker ?? 0);
    expect(statuses()).toEqual(['loading:en', 'listening:en']);
    runner.stop();
  });

  it('switches language on the same audio stream', async () => {
    const runner = new OffscreenSubtitleRunner();
    await runner.start(START);
    await runner.setLanguage('ja');
    expect(fake.openCapture).toHaveBeenCalledTimes(1);
    expect(fake.closeCapture).not.toHaveBeenCalled();
    expect(started()).toEqual(['en', 'ja']);
    expect(statuses().slice(-2)).toEqual(['loading:ja', 'listening:ja']);
    runner.stop();
  });

  it('starts a fresh listening turn when the video changes, without reopening the audio', async () => {
    const runner = new OffscreenSubtitleRunner();
    runner.startNewVideo();
    await runner.start(START);
    runner.startNewVideo();
    expect(started()).toEqual(['en', 'en']);
    expect(fake.openCapture).toHaveBeenCalledTimes(1);
    expect(statuses()).toEqual(['loading:en', 'listening:en']);
    runner.stop();
  });

  it('only the last of several quick language changes takes effect', async () => {
    const runner = new OffscreenSubtitleRunner();
    await runner.start(START);
    let release = (): void => undefined;
    fake.ensureModel.mockImplementationOnce(
      () => new Promise<undefined>((resolve) => (release = () => resolve(undefined))),
    );
    const first = runner.setLanguage('ja');
    await Promise.resolve();
    await runner.setLanguage('ko');
    release();
    await first;
    expect(started()).toEqual(['en', 'ko']);
    expect(statuses().at(-1)).toBe('listening:ko');
    runner.stop();
  });

  it('uses the newest language when it changes before the audio opens', async () => {
    let open = (): void => undefined;
    fake.openCapture.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          open = () => resolve({ tabId: 7, sampleRate: 48_000, close: fake.closeCapture });
        }),
    );
    const runner = new OffscreenSubtitleRunner();
    const starting = runner.start(START);
    await runner.setLanguage('fr');
    open();
    await starting;
    expect(started()).toEqual(['fr']);
    runner.stop();
  });

  it('reports where a failure happened and releases the audio', async () => {
    fake.ensureModel.mockRejectedValueOnce(new SessionError('download_failed'));
    await new OffscreenSubtitleRunner().start(START);
    fake.openCapture.mockRejectedValueOnce(new Error('Permission denied'));
    await new OffscreenSubtitleRunner().start(START);
    await new OffscreenSubtitleRunner().start(START);
    (fake.callbacks as WorkerClientCallbacks).onFatalError('crash');
    const codes = sent.flatMap((item) => (item.type === 'OFFSCREEN_STATUS' ? [item.errorCode] : []));
    expect(codes.filter(Boolean)).toEqual(['download_failed', 'capture_failed', 'audio_failed']);
    expect(fake.closeCapture).toHaveBeenCalledTimes(2);
  });

  it('shows one bar that never runs backwards, and only while downloading', async () => {
    const report = (ratios: readonly (number | null)[]) =>
      (async (...args: readonly unknown[]) => {
        const listener = args.at(-1) as (ratio: number | null) => void;
        ratios.forEach(listener);
      }) as unknown as () => Promise<undefined>;
    fake.ensureWorker.mockImplementationOnce(report([null, 0.5, 1]));
    fake.ensureModel.mockImplementationOnce(report([0, 0.5, 0.501, 1]));
    const runner = new OffscreenSubtitleRunner();
    await runner.start(START);
    const seen = sent.flatMap((item) =>
      item.type === 'OFFSCREEN_STATUS' ? [describeDownload(item.download)] : [],
    );
    expect(seen).toEqual(['none', null, 0.1, 0.2, 0.6, 1, 'none']);
    runner.stop();
  });

  it('keeps the background awake only while running', async () => {
    vi.useFakeTimers();
    const pings = () => sent.filter((item) => item.type === 'GET_STATUS').length;
    const runner = new OffscreenSubtitleRunner();
    await runner.start({ ...START, lang: 'auto' });
    expect(statuses().at(-1)).toBe('detecting:null');
    vi.advanceTimersByTime(60_000);
    expect(pings()).toBe(3);
    runner.stop();
    vi.advanceTimersByTime(60_000);
    expect(pings()).toBe(3);
  });

  it('starts translating by itself once the missing pack has arrived', async () => {
    vi.useFakeTimers();
    let availability = 'downloadable';
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('Translator', {
      availability: async () => availability,
      create: async () => ({ translate: async (text: string) => text }),
    });
    const states = () =>
      sent.flatMap((item) => (item.type === 'OFFSCREEN_STATUS' ? [item.translationState] : []));
    const runner = new OffscreenSubtitleRunner();
    await runner.start({ ...START, translateTo: 'vi' });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(states().filter((state) => state === 'needs_download')).toHaveLength(1);
    availability = 'available';
    await vi.advanceTimersByTimeAsync(3_000);
    expect(states().at(-1)).toBe('ready');
    runner.stop();
  });
});
