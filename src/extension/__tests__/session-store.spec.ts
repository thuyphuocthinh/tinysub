import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  HISTORY_SAVE_FAILED_KEY,
  TRANSCRIPT_HISTORY_STORAGE_KEY,
} from '../../domain/tinyasr.types';
import type { IncomingSession } from '../../domain/transcript-history';

function createArea() {
  const data = new Map<string, unknown>();
  return {
    data,
    get: vi.fn(async (key: string) => (data.has(key) ? { [key]: data.get(key) } : {})),
    set: vi.fn(async (items: Record<string, unknown>) => {
      for (const [key, value] of Object.entries(items)) data.set(key, structuredClone(value));
    }),
    remove: vi.fn(async (key: string) => void data.delete(key)),
  };
}

const VIDEO_A: IncomingSession = {
  tabId: 1,
  lang: 'en',
  title: 'Video A',
  videoKey: 'a',
  isPrivate: false,
  now: 1_000,
};

describe('extension/session-store', () => {
  let local = createArea();
  let session = createArea();
  let store: typeof import('../session-store');

  const say = (text: string, at: number) =>
    store.appendSessionCue({
      tabId: 1,
      lang: 'en',
      chunk: { text, durationSec: 3, trailSec: 0 },
      videoTime: { currentTime: at, seekable: true },
      elapsedSec: 0,
      now: at * 1_000,
    });
  const texts = async () => (await store.readSessionTranscript()).cues.map((item) => item.text);
  const saved = () => (local.data.get(TRANSCRIPT_HISTORY_STORAGE_KEY) ?? []) as readonly { title: string }[];

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    local = createArea();
    session = createArea();
    vi.stubGlobal('chrome', { storage: { local, session } });
    store = await import('../session-store');
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('spaces out sentences that were finished in the same batch', async () => {
    await store.beginSessionTranscript(VIDEO_A);
    const base = { tabId: 1, lang: 'en', videoTime: { currentTime: 20, seekable: true } } as const;
    const chunks = [
      { text: 'Are you coming?', durationSec: 2, trailSec: 3 },
      { text: 'Yes, right now.', durationSec: 2, trailSec: 0 },
    ];
    for (const chunk of chunks) await store.appendSessionCue({ ...base, chunk, elapsedSec: 0, now: 1 });
    const { cues } = await store.readSessionTranscript();
    expect(cues.map((cue) => [cue.startSec, cue.endSec])).toEqual([[15, 17], [18, 20]]);
  });

  it('keeps lines and pins when subtitles restart, even after the browser closes', async () => {
    await store.beginSessionTranscript(VIDEO_A);
    await say('First line is here.', 5);
    await store.bookmarkSessionLatestCue();
    await store.flushTranscriptHistory();
    session.data.clear();
    const resumed = await store.beginSessionTranscript({ ...VIDEO_A, tabId: 9, now: 2_000 });
    expect(resumed.cues.map((item) => [item.text, item.bookmarked])).toEqual([['First line is here.', true]]);
  });

  it('writes to disk without waiting for the user to stop', async () => {
    await store.beginSessionTranscript(VIDEO_A);
    await say('First line is here.', 5);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(saved()).toHaveLength(1);
  });

  it('never writes a private session to disk', async () => {
    await store.beginSessionTranscript({ ...VIDEO_A, isPrivate: true });
    await say('Secret line is here.', 5);
    await store.flushTranscriptHistory();
    await store.beginSessionTranscript({ ...VIDEO_A, videoKey: 'b' });
    expect(saved()).toEqual([]);
  });

  it('undoes a clear and keeps lines heard in the meantime', async () => {
    await store.beginSessionTranscript(VIDEO_A);
    await say('First line is here.', 5);
    expect(await store.clearSessionTranscript()).toEqual({ count: 1 });
    expect(saved()).toEqual([]);
    await say('Second line is here.', 30);
    await store.restoreClearedTranscript();
    expect(await texts()).toEqual(['First line is here.', 'Second line is here.']);
  });

  it('undoes a clear after the video has changed', async () => {
    await store.beginSessionTranscript(VIDEO_A);
    await say('First line is here.', 5);
    await store.clearSessionTranscript();
    await store.beginSessionTranscript({ ...VIDEO_A, title: 'Video B', videoKey: 'b', now: 2_000 });
    await store.restoreClearedTranscript();
    expect(await texts()).toEqual([]);
    expect(saved().map((item) => item.title)).toEqual(['Video A']);
  });

  it('drops the cleared copy once undo has expired', async () => {
    await store.beginSessionTranscript(VIDEO_A);
    await say('First line is here.', 5);
    await store.clearSessionTranscript();
    await vi.advanceTimersByTimeAsync(12_000);
    await store.restoreClearedTranscript();
    expect(await texts()).toEqual([]);
  });

  it('saves a late translation into the archived session', async () => {
    await store.beginSessionTranscript(VIDEO_A);
    const { cue } = await say('First line is here.', 5);
    await store.beginSessionTranscript({ ...VIDEO_A, videoKey: 'b', now: 2_000 });
    await store.updateSessionCueTranslation(cue?.id ?? '', 'Câu đầu tiên.');
    expect(saved()).toMatchObject([{ cues: [{ translatedText: 'Câu đầu tiên.' }] }]);
  });

  it('deletes every session at once', async () => {
    await store.beginSessionTranscript(VIDEO_A);
    await say('First line is here.', 5);
    await store.beginSessionTranscript({ ...VIDEO_A, videoKey: 'b', now: 2_000 });
    await say('Other line is here.', 5);
    await store.clearAllTranscripts();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await texts()).toEqual([]);
    expect(saved()).toEqual([]);
  });

  it('deletes one past session without touching the others, and undo brings it back', async () => {
    await store.beginSessionTranscript(VIDEO_A);
    await say('First line is here.', 5);
    const pastId = (await store.readSessionTranscript()).id;
    await store.beginSessionTranscript({ ...VIDEO_A, title: 'Video B', videoKey: 'b', now: 2_000 });
    await say('Second video speaks.', 6);
    await store.flushTranscriptHistory();

    expect(await store.deletePastSession(pastId)).toEqual({ count: 1 });
    expect(saved().map((item) => item.title)).toEqual(['Video B']);
    expect(await texts()).toEqual(['Second video speaks.']);

    await store.restoreClearedTranscript();
    expect(saved().map((item) => item.title).sort()).toEqual(['Video A', 'Video B']);
    expect(await texts()).toEqual(['Second video speaks.']);
    expect(await store.deletePastSession('missing')).toEqual({ count: 0 });
  });

  it('keeps the running session and raises a flag when the disk is full', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await store.beginSessionTranscript(VIDEO_A);
    await say('First line is here.', 5);
    local.set.mockRejectedValue(new Error('QUOTA_BYTES'));
    await store.flushTranscriptHistory();
    expect(await texts()).toEqual(['First line is here.']);
    expect(session.data.get(HISTORY_SAVE_FAILED_KEY)).toBe(true);
  });
});
