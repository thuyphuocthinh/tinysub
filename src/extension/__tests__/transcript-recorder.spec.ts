import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TRANSCRIPT_HISTORY_STORAGE_KEY, type RuntimeMessage } from '../../domain/tinyasr.types';
import { normalizeHistory } from '../../domain/transcript-history';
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

  it('gives every line its own id even when replayed lines are replaced', async () => {
    const say = (text: string, startAt: number, endAt: number) => ({ text, startAt, endAt });
    answer = (moments) => ({ seconds: moments.map((at) => at / 1_000), seekable: true });
    const lines = [say('One small step.', 61_000, 63_000), say('Then we go home.', 64_000, 66_000), say('See you later.', 67_000, 69_000)];
    await recorder.recordCommittedChunks(1, 'en', lines);
    vi.setSystemTime(80_000);
    await recorder.recordCommittedChunks(1, 'en', [...lines, say('A brand new line.', 70_000, 72_000)]);
    const { cues } = await (await import('../session-store')).readSessionTranscript();
    expect(cues.map((cue) => cue.text)).toEqual([...lines.map((line) => line.text), 'A brand new line.']);
    expect(new Set(cues.map((cue) => cue.id)).size).toBe(4);
  });

  it('keeps a line spoken before the switch in the old video, even when it is recognised later', async () => {
    answer = (moments) => ({ seconds: moments.map((at) => at / 1_000 - 50), seekable: true });
    await recorder.recordCommittedChunks(1, 'en', CHUNKS);
    await recorder.followVideoChange({ tabId: 1, lang: 'en', url: 'https://a.dev/next', beforeSwitch: async () => undefined });
    answer = () => ({ seconds: [0, 1, 1, 2], seekable: true });
    vi.setSystemTime(74_000);
    await recorder.recordCommittedChunks(1, 'en', [
      { text: 'Last words of the old one.', startAt: 67_000, endAt: 69_000 },
      { text: 'Welcome to the new one.', startAt: 71_000, endAt: 73_000 },
    ]);
    const store = await import('../session-store');
    expect((await store.readSessionTranscript()).cues.map((cue) => cue.text)).toEqual(['Welcome to the new one.']);
    const stored = await chrome.storage.local.get(TRANSCRIPT_HISTORY_STORAGE_KEY);
    const old = normalizeHistory(stored[TRANSCRIPT_HISTORY_STORAGE_KEY]).find((item) => item.title === 'A');
    expect(old?.cues.map((cue) => [cue.text, cue.startSec])).toEqual([
      ['Are you coming?', 11],
      ['Yes, right now.', 14],
      ['Last words of the old one.', 16],
    ]);
  });

  it('falls back to session time when the page has no video', async () => {
    answer = () => ({ seconds: [], seekable: false });
    expect(await record()).toEqual([[1, 3, false], [4, 6, false]]);
  });
});
