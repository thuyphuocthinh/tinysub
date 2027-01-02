import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { VoiceClip } from '../../../domain/voice-clip';
import { VoiceTake, type VoiceSnapshot } from '../voice-take';

const mic = vi.hoisted(() => ({
  record: vi.fn(async (): Promise<void> => undefined),
  finish: vi.fn((): unknown => null),
  closeMic: vi.fn(),
  play: vi.fn(async (): Promise<void> => undefined),
  stopPlaying: vi.fn(),
  dispose: vi.fn(),
}));
vi.mock('../../../engine/voice-recorder', () => ({
  VoiceRecorder: class {
    constructor() {
      return mic;
    }
  },
  explainMicProblem: async () => 'denied',
}));

const clip: VoiceClip = { samples: new Float32Array(1), sampleRate: 1, startSec: 0, durationSec: 1, gain: 1 };
const never = (): Promise<void> => new Promise(() => undefined);

describe('ui/sidepanel/voice-take', () => {
  const onChange = vi.fn<(snapshot: VoiceSnapshot) => void>();
  const now = () => onChange.mock.lastCall?.[0];
  let take: VoiceTake;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', globalThis);
    vi.clearAllMocks();
    take = new VoiceTake(onChange);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('keeps the take after stopping, and plays nothing until asked', async () => {
    mic.finish.mockReturnValueOnce(clip);
    await take.record();
    expect(now()?.status).toBe('recording');
    take.finish();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(now()).toEqual({ status: 'off', hasClip: true, notice: null });
    expect(mic.play).not.toHaveBeenCalled();
    take.play();
    expect(now()?.status).toBe('playing');
    await vi.advanceTimersByTimeAsync(0);
    expect([now()?.status, mic.play.mock.calls]).toEqual(['off', [[clip]]]);
  });

  it('says so when nothing was heard', async () => {
    await take.record();
    take.finish();
    expect(now()).toEqual({ status: 'off', hasClip: false, notice: 'silent' });
  });

  it('drops the old take and turns the microphone off for a new take or another line', async () => {
    mic.finish.mockReturnValueOnce(clip);
    await take.record();
    take.finish();
    mic.closeMic.mockClear();
    await take.record();
    expect(now()).toEqual({ status: 'recording', hasClip: false, notice: null });
    take.reset();
    expect(now()).toEqual({ status: 'off', hasClip: false, notice: null });
    expect(mic.closeMic).toHaveBeenCalledTimes(2);
  });

  it('stops by itself when the learner forgets to', async () => {
    await take.record();
    await vi.advanceTimersByTimeAsync(30_000);
    expect([now()?.status, mic.finish.mock.calls.length]).toEqual(['off', 1]);
  });

  it('cancels while the microphone is still opening', async () => {
    mic.record.mockImplementationOnce(never);
    void take.record();
    expect(now()?.status).toBe('opening');
    take.finish();
    expect(now()).toEqual({ status: 'off', hasClip: false, notice: null });
  });

  it('explains a refused microphone, unless the learner already left', async () => {
    mic.record.mockRejectedValueOnce(new Error('no'));
    await take.record();
    expect(now()).toEqual({ status: 'off', hasClip: false, notice: 'denied' });
    mic.record.mockRejectedValueOnce(new Error('no'));
    const late = take.record();
    take.dispose();
    await late;
    expect(now()?.notice).toBeNull();
    expect(mic.dispose).toHaveBeenCalledOnce();
  });

  it('can be silenced while playing and played again', async () => {
    mic.finish.mockReturnValueOnce(clip);
    await take.record();
    take.finish();
    mic.play.mockImplementationOnce(never);
    take.play();
    take.hush();
    expect(now()).toEqual({ status: 'off', hasClip: true, notice: null });
    take.play();
    expect(mic.play).toHaveBeenCalledTimes(2);
  });
});
