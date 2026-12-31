import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IdleTimer } from '../overlay-idle';

describe('extension/overlay-idle', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('goes idle even while the same text keeps arriving', () => {
    const onIdle = vi.fn();
    const timer = new IdleTimer({ delayMs: 5_000, isPaused: () => false, onIdle });
    expect(timer.touch('hello')).toBe(true);
    vi.advanceTimersByTime(4_000);
    expect(timer.touch('hello')).toBe(false);
    vi.advanceTimersByTime(1_000);
    expect(onIdle).toHaveBeenCalledTimes(1);
  });

  it('restarts the wait when the text changes', () => {
    const onIdle = vi.fn();
    const timer = new IdleTimer({ delayMs: 5_000, isPaused: () => false, onIdle });
    timer.touch('hello');
    vi.advanceTimersByTime(4_000);
    expect(timer.touch('hello world')).toBe(true);
    vi.advanceTimersByTime(4_000);
    expect(onIdle).not.toHaveBeenCalled();
  });

  it('waits while the video is paused, and never fires after stop', () => {
    const onIdle = vi.fn();
    let paused = true;
    const timer = new IdleTimer({ delayMs: 5_000, isPaused: () => paused, onIdle });
    timer.touch('hello');
    vi.advanceTimersByTime(20_000);
    expect(onIdle).not.toHaveBeenCalled();
    paused = false;
    vi.advanceTimersByTime(5_000);
    expect(onIdle).toHaveBeenCalledTimes(1);
    timer.touch('again');
    timer.stop();
    vi.advanceTimersByTime(20_000);
    expect(onIdle).toHaveBeenCalledTimes(1);
  });
});
