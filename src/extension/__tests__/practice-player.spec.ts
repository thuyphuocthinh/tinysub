import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toPracticePlan, type PracticeEvent } from '../../domain/practice';
import { PracticePlayer } from '../practice-player';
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

describe('extension/practice-player', () => {
  let video: FakeVideo;
  let events: PracticeEvent[];
  const phases = () => events.map((event) => (event.type === 'phase' ? event.phase : event.reason));
  const open = () => new PracticePlayer(video as unknown as HTMLMediaElement, (event) => events.push(event));
  const plan = toPracticePlan({ startSec: 10, endSec: 12 }, 1);
  const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

  beforeEach(async () => {
    vi.useFakeTimers();
    video = new FakeVideo();
    events = [];
    video.currentTime = 50;
    await video.play();
    await pass(10);
  });
  afterEach(() => vi.useRealTimers());

  it('pauses the video and then stays quiet until asked', async () => {
    const player = open();
    await pass(60_000);
    expect([video.paused, Math.round(video.currentTime), phases()]).toEqual([true, 50, []]);
    player.leave();
    expect([video.paused, Math.round(video.currentTime)]).toEqual([false, 50]);
  });

  it('plays the line once, stops at its end, and never repeats by itself', async () => {
    const player = open();
    player.play(plan);
    await pass(340);
    expect(Math.round(video.currentTime)).toBe(50);
    await pass(10 + 2_600);
    expect(video.paused).toBe(false);
    await pass(150);
    expect([video.paused, phases()]).toEqual([true, ['line', 'idle']]);
    expect(video.currentTime).toBeLessThan(plan.toSec + 0.02);
    await pass(60_000);
    expect(phases()).toEqual(['line', 'idle']);
    player.play(plan);
    await pass(100);
    expect(video.currentTime).toBeLessThan(10);
    player.leave();
  });

  it('stops when asked and changes speed while the line is playing', async () => {
    const player = open();
    player.play(plan);
    await pass(1_000);
    player.setRate(0.75);
    expect([video.playbackRate, video.paused]).toEqual([0.75, false]);
    player.stop();
    await pass(5_000);
    expect([video.paused, phases()]).toEqual([true, ['line', 'idle']]);
    player.leave();
    expect([video.playbackRate, video.paused, Math.round(video.currentTime)]).toEqual([1, false, 50]);
  });

  it('follows quick presses without mistaking itself for the viewer', async () => {
    const player = open();
    for (const wait of [0, 1, 400, 1_000, 2_700, 4_000]) {
      player.play(plan);
      await pass(wait);
      player.stop();
      await pass(1);
      player.play(toPracticePlan({ startSec: 30, endSec: 32 }, 1));
      await pass(wait);
    }
    expect(phases()).not.toContain('viewer');
    player.leave();
  });

  it.each([
    ['pauses the line', 1_000, () => video.pause()],
    ['presses play while it waits', 8_000, () => void video.play()],
    ['seeks elsewhere', 1_000, () => void (video.currentTime = 90)],
    ['opens another video', 1_000, () => void video.dispatchEvent(new Event('emptied'))],
  ])('ends and keeps the place when the viewer %s', async (_name, at, act) => {
    const player = open();
    player.play(toPracticePlan({ startSec: 10, endSec: 12 }, 0.75));
    await pass(at);
    act();
    await pass(5);
    expect(phases().at(-1)).toBe('viewer');
    expect(video.playbackRate).toBe(1);
    const place = video.currentTime;
    player.leave();
    expect(video.currentTime).toBeCloseTo(place);
  });

  it('notices the viewer seeking or playing before any line was heard', async () => {
    open();
    await pass(1_000);
    video.currentTime = 80;
    await pass(5);
    expect(phases()).toEqual(['viewer']);
    expect(video.currentTime).toBe(80);
  });

  it('reports a page that refuses to play and leaves the video as it was', async () => {
    video.pause();
    video.refuses = 'NotAllowedError';
    open().play(plan);
    await pass(5);
    expect(phases()).toEqual(['line', 'blocked']);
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
