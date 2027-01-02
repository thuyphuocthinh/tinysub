import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { findBlockedPlayer, findPlayerFrame, queryFrameVideoTimes } from '../player-frames';

interface Injection {
  readonly files?: readonly string[];
}

const FOREIGN = { score: 0, seconds: [], blockedOrigin: 'https://player.dev', blockedArea: 9_000 };

describe('extension/player-frames', () => {
  let frames: readonly { readonly frameId: number; readonly result: unknown }[];
  let allowed: boolean;

  beforeEach(() => {
    allowed = false;
    const executeScript = async ({ files }: Injection) => (files ? [] : frames);
    vi.stubGlobal('chrome', {
      scripting: { executeScript },
      permissions: { contains: async () => allowed },
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('finds the frame that holds the video and reads times from it', async () => {
    const player = { score: 500, seconds: [11, 13], blockedOrigin: null, blockedArea: 0 };
    frames = [{ frameId: 0, result: FOREIGN }, { frameId: 7, result: player }, { frameId: 8, result: null }];
    expect(await queryFrameVideoTimes(1, [61_000, 63_000])).toEqual({ seconds: [11, 13], seekable: true });
    expect(await findPlayerFrame(1)).toBe(7);
    expect(await findBlockedPlayer(1)).toBeNull();
  });

  it('asks for a foreign player only until the site is allowed', async () => {
    frames = [{ frameId: 0, result: FOREIGN }];
    expect(await findBlockedPlayer(1)).toBe('https://player.dev');
    expect(await findPlayerFrame(1)).toBeNull();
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
