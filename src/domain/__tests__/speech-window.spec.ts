import { describe, expect, it } from 'vitest';
import { getSpeechWindowRule, SpeechWindow } from '../speech-window';

const RULE = { minSec: 4, relaxedSec: 9, maxSec: 11, leadInSec: 0.5, clockSpeed: 3 };
const CHUNK_SEC = 0.04;
const LOUD = 0.3;

/** Nghe `seconds` giây ở một mức âm lượng, trả về giây đầu tiên bộ đếm bảo cắt. */
function hearUntilCut(window: SpeechWindow, seconds: number, level: number): number | null {
  const chunk = new Float32Array(640).fill(level);
  for (let i = 1; i <= Math.round(seconds / CHUNK_SEC); i += 1) {
    if (window.hear(chunk)) return i * CHUNK_SEC;
  }
  return null;
}

describe('domain/SpeechWindow', () => {
  it('only limits Japanese', () => {
    expect(getSpeechWindowRule('ja')).not.toBeNull();
    expect(getSpeechWindowRule('vi')).toBeNull();
    expect(getSpeechWindowRule('en')).toBeNull();
  });

  it('waits for the minimum length, then cuts at a clear pause', () => {
    const window = new SpeechWindow(RULE);
    expect(hearUntilCut(window, 2, LOUD)).toBeNull();
    expect(hearUntilCut(window, 0.4, 0)).toBeNull();
    expect(hearUntilCut(window, 3, LOUD)).toBeNull();
    expect(hearUntilCut(window, 0.4, 0)).toBeCloseTo(0.2);
  });

  it('accepts a weaker pause only when the speech has run long', () => {
    const weakPause = LOUD / 6;
    const early = new SpeechWindow(RULE);
    hearUntilCut(early, 5, LOUD);
    expect(hearUntilCut(early, 0.4, weakPause)).toBeNull();
    const late = new SpeechWindow(RULE);
    hearUntilCut(late, 9, LOUD);
    expect(hearUntilCut(late, 0.4, weakPause)).toBeCloseTo(0.2);
  });

  it('cuts at the maximum length even without a pause', () => {
    expect(hearUntilCut(new SpeechWindow(RULE), 20, LOUD)).toBeCloseTo(11);
  });

  it('starts counting again once speech is settled or a long silence passes', () => {
    const settled = new SpeechWindow(RULE);
    hearUntilCut(settled, 10, LOUD);
    settled.settle(0.5);
    expect(hearUntilCut(settled, 20, LOUD)).toBeCloseTo(10.5, 1);

    const silent = new SpeechWindow(RULE);
    hearUntilCut(silent, 3, LOUD);
    expect(hearUntilCut(silent, 5, 0)).toBeNull();
    expect(hearUntilCut(silent, 20, LOUD)).toBeCloseTo(10, 0);
  });
});
