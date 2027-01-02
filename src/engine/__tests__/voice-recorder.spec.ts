import { afterEach, describe, expect, it, vi } from 'vitest';
import { explainMicProblem, requestMicAccess, toMicProblem, VoiceRecorder } from '../voice-recorder';

function fakeMic(): { stop: ReturnType<typeof vi.fn>; stream: MediaStream } {
  const stop = vi.fn();
  return { stop, stream: { getTracks: () => [{ stop }] } as unknown as MediaStream };
}

describe('engine/voice-recorder', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('tells a refusal from a missing microphone', () => {
    expect(toMicProblem(new DOMException('', 'NotAllowedError'))).toBe('denied');
    expect(toMicProblem(new DOMException('', 'NotFoundError'))).toBe('no_device');
    expect(toMicProblem(new Error('busy'))).toBe('failed');
  });

  it.each([
    ['prompt', 'not_kept'],
    ['denied', 'denied'],
    ['granted', 'denied'],
  ])('explains a refusal while the permission is %s as %s', async (state, problem) => {
    vi.stubGlobal('navigator', { permissions: { query: async () => ({ state }) } });
    expect(await explainMicProblem(new DOMException('', 'NotAllowedError'))).toBe(problem);
  });

  it('turns the microphone off right after asking for access', async () => {
    const { stop, stream } = fakeMic();
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async () => stream } });
    await requestMicAccess();
    expect(stop).toHaveBeenCalledOnce();
  });

  it('turns off a microphone that opens after the learner has already left', async () => {
    const { stop, stream } = fakeMic();
    const late = new Promise<MediaStream>((resolve) => setTimeout(() => resolve(stream), 1));
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: () => late } });
    const recorder = new VoiceRecorder();
    const opening = recorder.record();
    recorder.dispose();
    await opening;
    expect(stop).toHaveBeenCalledOnce();
  });
});
