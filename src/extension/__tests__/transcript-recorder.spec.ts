import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RuntimeMessage } from '../../domain/tinyasr.types';
import type { VideoTimes } from '../../domain/video-timeline';

function createArea() {
  const data: Record<string, unknown> = {};
  return {
    get: async (key: string) => ({ [key]: data[key] }),
    set: async (items: Record<string, unknown>) => void Object.assign(data, items),
  };
}

const CHUNKS = [
  { text: 'Are you coming?', startAt: 61_000, endAt: 63_000 },
  { text: 'Yes, right now.', startAt: 64_000, endAt: 66_000 },
];

describe('extension/transcript-recorder', () => {
  let recorder: typeof import('../transcript-recorder');
  let answer: (moments: readonly number[]) => VideoTimes;

  beforeEach(async () => {
    vi.useFakeTimers({ now: 60_000 });
    vi.resetModules();
    const ask = async (_tabId: number, message: RuntimeMessage) =>
      message.type === 'OVERLAY_GET_VIDEO_TIMES' ? answer(message.moments) : undefined;
    vi.stubGlobal('chrome', {
      storage: { local: createArea(), session: createArea() },
      tabs: { sendMessage: ask, get: async () => ({ title: 'A', url: 'https://a.dev/v', incognito: false }) },
    });
    recorder = await import('../transcript-recorder');
    await recorder.openTranscript(1, 'en', 'A');
    vi.setSystemTime(70_000);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const record = async () =>
    (await recorder.recordCommittedChunks(1, 'en', CHUNKS)).map((cue) => [cue.startSec, cue.endSec, cue.seekable]);

  it('places each line where the video was when it was spoken, not when it was recognised', async () => {
    answer = (moments) => ({ seconds: moments.map((at) => at / 1_000 - 50), seekable: true });
    expect(await record()).toEqual([[11, 13, true], [14, 16, true]]);
  });

  it('falls back to session time when the page has no video', async () => {
    answer = () => ({ seconds: [], seekable: false });
    expect(await record()).toEqual([[1, 3, false], [4, 6, false]]);
  });
});
