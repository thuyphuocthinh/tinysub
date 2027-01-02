import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toPracticePlan, type PracticeEvent } from '../../domain/practice';
import { PracticeLoop } from '../practice-loop';
import { PracticeMute } from '../practice-mute';

/** Video giả: thời gian chạy theo đồng hồ giả, sự kiện phát ra sau một nhịp như trình duyệt thật. */
class FakeVideo extends EventTarget {
  paused = true;
  ended = false;
  isConnected = true;
  refuses: string | null = null;
  private rate = 1;
  private time = 0;
  private since = Date.now();

  get currentTime(): number {
    return this.paused ? this.time : this.time + ((Date.now() - this.since) / 1_000) * this.rate;
  }
  set currentTime(value: number) {
    this.time = value;
    this.since = Date.now();
    this.emit('seeking');
  }
  get playbackRate(): number {
    return this.rate;
  }
  set playbackRate(value: number) {
    this.time = this.currentTime;
    this.since = Date.now();
    this.rate = value;
  }
  async play(): Promise<void> {
    if (this.refuses) throw new DOMException('no', this.refuses);
    if (!this.paused) return;
    this.paused = false;
    this.since = Date.now();
    this.emit('play');
  }
  pause(): void {
    if (this.paused) return;
    this.time = this.currentTime;
    this.paused = true;
    this.emit('pause');
  }
  private emit(type: string): void {
    setTimeout(() => this.dispatchEvent(new Event(type)), 0);
  }
}

describe('extension/practice-loop', () => {
  let video: FakeVideo;
  let events: PracticeEvent[];
  const phases = () => events.map((event) => (event.type === 'phase' ? event.phase : event.reason));
  const open = () => new PracticeLoop(video as unknown as HTMLMediaElement, (event) => events.push(event));
  const plan = toPracticePlan({ startSec: 10, endSec: 12 }, 1);
  /** Video đang chạy thì dừng một nhịp rồi mới nhảy tới câu. */
  const settle = () => vi.advanceTimersByTimeAsync(350);

  beforeEach(async () => {
    vi.useFakeTimers();
    video = new FakeVideo();
    events = [];
    video.currentTime = 50;
    await video.play();
    await vi.advanceTimersByTimeAsync(10);
  });
  afterEach(() => vi.useRealTimers());

  it('plays the line, waits for the learner, then plays it again', async () => {
    const loop = open();
    loop.play(plan);
    await vi.advanceTimersByTimeAsync(340);
    expect([video.paused, Math.round(video.currentTime)]).toEqual([true, 50]);
    await vi.advanceTimersByTimeAsync(10);
    await vi.advanceTimersByTimeAsync(2_650);
    expect(video.paused).toBe(false);
    await vi.advanceTimersByTimeAsync(100);
    expect(video.paused).toBe(true);
    expect(video.currentTime).toBeLessThan(plan.toSec + 0.02);
    await vi.advanceTimersByTimeAsync(plan.speakMs - 200);
    expect(phases()).toEqual(['listen', 'speak']);
    await vi.advanceTimersByTimeAsync(200);
    expect(phases()).toEqual(['listen', 'speak', 'listen']);
    expect(video.currentTime).toBeLessThan(10);
    loop.leave();
  });

  it('puts the video back where it was, at its own speed', async () => {
    const loop = open();
    loop.play(toPracticePlan({ startSec: 10, endSec: 12 }, 0.75));
    await settle();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(video.playbackRate).toBe(0.75);
    loop.leave();
    expect([video.playbackRate, video.paused]).toEqual([1, false]);
    expect(video.currentTime).toBeCloseTo(50, 0);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(phases()).toEqual(['listen', 'speak']);
  });

  it('moves to another line at any moment without mistaking itself for the viewer', async () => {
    const loop = open();
    for (const wait of [0, 1, 1_000, 2_700, 4_000]) {
      loop.play(plan);
      await vi.advanceTimersByTimeAsync(wait);
      loop.play(toPracticePlan({ startSec: 30, endSec: 32 }, 1));
      await vi.advanceTimersByTimeAsync(5);
    }
    expect(phases()).not.toContain('viewer');
    expect(video.currentTime).toBeCloseTo(29.6, 1);
    loop.leave();
  });

  it.each([
    ['pauses while listening', 1_000, () => video.pause()],
    ['presses play while speaking', 3_500, () => void video.play()],
    ['seeks elsewhere', 1_000, () => void (video.currentTime = 90)],
    ['opens another video', 1_000, () => void video.dispatchEvent(new Event('emptied'))],
  ])('stops and keeps the place when the viewer %s', async (_name, at, act) => {
    const loop = open();
    loop.play(toPracticePlan({ startSec: 10, endSec: 12 }, 0.75));
    await settle();
    await vi.advanceTimersByTimeAsync(at === 1_000 ? at : 4_500);
    act();
    await vi.advanceTimersByTimeAsync(5);
    expect(phases().at(-1)).toBe('viewer');
    expect(video.playbackRate).toBe(1);
    const place = video.currentTime;
    loop.leave();
    expect(video.currentTime).toBeCloseTo(place);
  });

  it('reports a page that refuses to play and leaves the video as it was', async () => {
    video.pause();
    video.refuses = 'NotAllowedError';
    open().play(plan);
    await vi.advanceTimersByTimeAsync(5);
    expect(phases()).toEqual(['listen', 'blocked']);
    expect([video.paused, video.playbackRate]).toEqual([true, 1]);
    expect(video.currentTime).toBeCloseTo(50, 0);
  });
});

describe('extension/practice-mute', () => {
  it('sends silence until the open sentence settles, then nothing, then sound again', () => {
    const mute = new PracticeMute();
    const sound = () => Float32Array.of(0.5, -0.5);
    expect(mute.pass(sound(), 0)).toEqual(sound());
    mute.set(true, 1_000);
    expect(mute.pass(sound(), 1_500)).toEqual(Float32Array.of(0, 0));
    expect(mute.pass(sound(), 4_500)).toBeNull();
    mute.set(false, 9_000);
    expect(mute.pass(sound(), 9_100)).toEqual(sound());
  });

  it('ends the open sentence where practice began, and drops words heard in the silence', () => {
    const mute = new PracticeMute();
    const line = (startAt: number, endAt: number) => ({ text: 'line', startAt, endAt });
    expect(mute.trim([line(0, 900)])).toEqual([line(0, 900)]);
    mute.set(true, 1_000);
    expect(mute.trim([line(0, 900), line(500, 3_600), line(1_500, 2_000)])).toEqual([line(0, 900), line(500, 1_000)]);
    mute.set(false, 4_000);
    expect(mute.trim([line(500, 9_000), line(5_000, 6_000)])).toEqual([line(500, 9_000), line(5_000, 6_000)]);
  });
});
