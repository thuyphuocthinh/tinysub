import { describe, expect, it } from 'vitest';
import { AudioClock } from '../audio-clock';
import { resolveCueTiming, VideoTimeline } from '../video-timeline';

describe('domain/audio-clock', () => {
  it('ignores arrival jitter but follows a real gap in the audio', () => {
    const clock = new AudioClock();
    expect(clock.toWallClock(1)).toBeNull();
    clock.advance(1, 1_000);
    clock.advance(1, 2_100);
    clock.advance(1, 3_000);
    expect(clock.toWallClock(2.5)).toBe(2_500);
    clock.advance(1, 20_000);
    expect(clock.toWallClock(2.5)).toBe(2_500);
    expect(clock.toWallClock(3.5)).toBe(19_500);
  });
});

describe('domain/video-timeline', () => {
  it('finds where the video was through pause, seek and speed changes', () => {
    const timeline = new VideoTimeline();
    expect(timeline.timeAt(1)).toBeNull();
    timeline.record({ at: 10_000, currentTime: 5, rate: 1 });
    timeline.record({ at: 12_000, currentTime: 7, rate: 0 });
    timeline.record({ at: 20_000, currentTime: 100, rate: 2 });
    expect([9_000, 11_500, 15_000, 21_000].map((at) => timeline.timeAt(at))).toEqual([5, 6.5, 7, 102]);
  });

  it('forgets old positions but still knows a long pause', () => {
    const timeline = new VideoTimeline();
    timeline.record({ at: 0, currentTime: 1, rate: 1 });
    timeline.record({ at: 1_000, currentTime: 2, rate: 0 });
    timeline.record({ at: 500_000, currentTime: 2, rate: 1 });
    timeline.record({ at: 500_250, currentTime: 2.25, rate: 1 });
    expect(timeline.timeAt(499_000)).toBe(2);
    timeline.reset();
    timeline.record({ at: 500_500, currentTime: 0, rate: 1 });
    expect(timeline.timeAt(499_000)).toBe(0);
  });

  it('times a line from its end when the viewer seeked in the middle of it', () => {
    expect(resolveCueTiming(10, 14, 4, true)).toEqual({ startSec: 10, endSec: 14, seekable: true });
    expect(resolveCueTiming(10, 18, 4, true).startSec).toBe(10);
    expect(resolveCueTiming(10, 300, 4, true).startSec).toBe(296);
    expect(resolveCueTiming(300, 11, 4, true).startSec).toBe(7);
    expect(resolveCueTiming(0, 0, 4, false)).toEqual({ startSec: 0, endSec: 0, seekable: false });
  });
});
