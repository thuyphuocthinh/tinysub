import { describe, expect, it } from 'vitest';
import {
  listBlockedOrigins,
  pickPlayer,
  toPermissionPattern,
  toVideoTimes,
  toWebOrigin,
  type PlayerReport,
} from '../embedded-player';

const report = (frameId: number, patch: Partial<PlayerReport> = {}): PlayerReport => ({
  frameId,
  score: 0,
  seconds: [],
  blockedOrigin: null,
  blockedArea: 0,
  ...patch,
});

describe('domain/embedded-player', () => {
  it('picks the frame with the largest playing video, not a small ad', () => {
    const reports = [report(0), report(3, { score: 90_000 }), report(5, { score: 900_000 })];
    expect(pickPlayer(reports)?.frameId).toBe(5);
    expect(pickPlayer([report(0), report(1)])).toBeNull();
  });

  it('only trusts a complete answer about video times', () => {
    const player = report(2, { score: 10, seconds: [4, 6] });
    expect(toVideoTimes(player, 2)).toEqual({ seconds: [4, 6], seekable: true });
    expect(toVideoTimes(player, 4).seekable).toBe(false);
    expect(toVideoTimes(null, 2).seekable).toBe(false);
  });

  it('asks about the largest foreign frame first, and not at all once a video is reachable', () => {
    const reports = [
      report(0, { blockedOrigin: 'https://ads.dev', blockedArea: 100 }),
      report(4, { blockedOrigin: 'https://player.dev', blockedArea: 9_000 }),
    ];
    expect(listBlockedOrigins(reports)).toEqual(['https://player.dev', 'https://ads.dev']);
    expect(listBlockedOrigins([...reports, report(6, { score: 5 })])).toEqual([]);
  });

  it('asks Chrome for exactly one site and ignores frames without a web address', () => {
    expect(toPermissionPattern('https://player.dev:8443')).toBe('https://player.dev/*');
    expect(toWebOrigin('https://player.dev/embed?id=1')).toBe('https://player.dev');
    expect(toWebOrigin('about:blank')).toBeNull();
    expect(toWebOrigin('')).toBeNull();
  });
});
