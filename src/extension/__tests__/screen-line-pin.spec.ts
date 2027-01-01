import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RuntimeMessage } from '../../domain/tinyasr.types';

function createArea() {
  const data: Record<string, unknown> = {};
  return {
    get: async (key: string) => ({ [key]: data[key] }),
    set: async (items: Record<string, unknown>) => void Object.assign(data, items),
  };
}

const live = (liveLine: string, translatedLine = '', translatedFrom = '') => ({
  committedLine: '',
  liveLine,
  translatedLine,
  translatedFrom,
});

describe('extension/screen-line-pin', () => {
  let pin: typeof import('../screen-line-pin');
  let recorder: typeof import('../transcript-recorder');
  let store: typeof import('../session-store');

  beforeEach(async () => {
    vi.useFakeTimers({ now: 60_000 });
    vi.resetModules();
    const answer = async (_tabId: number, message: RuntimeMessage) =>
      message.type === 'OVERLAY_GET_VIDEO_TIMES'
        ? { seconds: message.moments.map((at) => at / 1_000 - 50), seekable: true }
        : undefined;
    vi.stubGlobal('chrome', {
      storage: { local: createArea(), session: createArea() },
      tabs: { sendMessage: answer, get: async () => ({ title: 'A', url: 'https://a.dev/v', incognito: false }) },
    });
    store = await import('../session-store');
    recorder = await import('../transcript-recorder');
    pin = await import('../screen-line-pin');
    await recorder.openTranscript(1, 'en', 'A');
    vi.setSystemTime(70_000);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  let clock = 61_000;
  const save = async (text: string): Promise<void> => {
    clock += 2_000;
    const chunk = { text, startAt: clock, endAt: clock + 1_500 };
    await pin.settlePendingPins(await recorder.recordCommittedChunks(1, 'en', [chunk]));
  };
  const pinned = async () =>
    (await store.readSessionTranscript()).cues.flatMap((cue) => (cue.bookmarked ? [cue.text] : []));

  it('pins the sentence still being spoken, not the one saved before it', async () => {
    await save('Many people like birds.');
    pin.noteScreenLine(live('The cabbage juice'));
    expect(await pin.pinScreenLine()).toEqual({ status: 'pinned', text: 'The cabbage juice' });
    expect(await pinned()).toEqual([]);
    pin.noteScreenLine(live('The cabbage juice changes colour'));
    expect((await pin.pinScreenLine()).status).toBe('already');
    await save('The cabbage juice changes colour.');
    expect(await pinned()).toEqual(['The cabbage juice changes colour.']);
  });

  it('pins at once when the sentence on screen is already saved', async () => {
    await save('Many people like birds.');
    pin.noteScreenLine({ committedLine: 'Many people like birds.', liveLine: '' });
    expect((await pin.pinScreenLine()).status).toBe('pinned');
    expect(await pinned()).toEqual(['Many people like birds.']);
    expect((await pin.pinScreenLine()).status).toBe('already');
  });

  it('keeps the pinned words and their translation when subtitles stop first', async () => {
    pin.noteScreenLine(live('See you tomorrow', 'Hẹn mai gặp', 'See you tomorrow'));
    await pin.pinScreenLine();
    await pin.savePendingPins(1, 'en');
    const { cues } = await store.readSessionTranscript();
    expect(cues).toMatchObject([
      { text: 'See you tomorrow', translatedText: 'Hẹn mai gặp', bookmarked: true, seekable: true },
    ]);
  });

  it('pins the old line when a known part of the video is replayed', async () => {
    await save('Many people like birds.');
    pin.resetScreenLine();
    pin.noteScreenLine(live('Many people'));
    await pin.pinScreenLine();
    await pin.settlePendingPins([]);
    expect(await pinned()).toEqual(['Many people like birds.']);
  });

  it('says so when there is nothing to pin', async () => {
    expect((await pin.pinScreenLine()).status).toBe('none');
  });
});
