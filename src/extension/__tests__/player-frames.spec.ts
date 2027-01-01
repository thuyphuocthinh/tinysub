import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { findBlockedPlayer, queryFrameVideoTimes, seekFrameVideo } from '../player-frames';

interface Injection {
  readonly target: { readonly frameIds?: readonly number[] };
  readonly files?: readonly string[];
}

const FOREIGN = { score: 0, seconds: [], blockedOrigin: 'https://player.dev', blockedArea: 9_000 };

describe('extension/player-frames', () => {
  let frames: readonly { readonly frameId: number; readonly result: unknown }[];
  let allowed: boolean;
  let seekTargets: (readonly number[])[];

  beforeEach(() => {
    allowed = false;
    seekTargets = [];
    const executeScript = async ({ target, files }: Injection) => {
      if (files) return [];
      if (!target.frameIds) return frames;
      seekTargets.push(target.frameIds);
      return [{ frameId: target.frameIds[0], result: true }];
    };
    vi.stubGlobal('chrome', {
      scripting: { executeScript },
      permissions: { contains: async () => allowed },
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('reads times from, and seeks, the frame that holds the video', async () => {
    const player = { score: 500, seconds: [11, 13], blockedOrigin: null, blockedArea: 0 };
    frames = [{ frameId: 0, result: FOREIGN }, { frameId: 7, result: player }, { frameId: 8, result: null }];
    expect(await queryFrameVideoTimes(1, [61_000, 63_000])).toEqual({ seconds: [11, 13], seekable: true });
    expect(await seekFrameVideo(1, 11)).toBe(true);
    expect(seekTargets).toEqual([[7]]);
    expect(await findBlockedPlayer(1)).toBeNull();
  });

  it('asks for a foreign player only until the site is allowed', async () => {
    frames = [{ frameId: 0, result: FOREIGN }];
    expect(await findBlockedPlayer(1)).toBe('https://player.dev');
    expect(await seekFrameVideo(1, 11)).toBe(false);
    allowed = true;
    expect(await findBlockedPlayer(1)).toBeNull();
  });

  it('keeps subtitles working when the tab cannot be reached', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.stubGlobal('chrome', { scripting: { executeScript: () => Promise.reject(new Error('gone')) } });
    expect(await queryFrameVideoTimes(1, [1, 2])).toEqual({ seconds: [], seekable: false });
    expect(await findBlockedPlayer(1)).toBeNull();
  });
});
