import { describe, expect, it } from 'vitest';
import { placePopup } from '../../lib/popup-placement';

const VIEW = { width: 380, height: 640 };
const wordAt = (left: number, top: number): { top: number; bottom: number; left: number; width: number } => ({ top, bottom: top + 20, left, width: 40 });

describe('ui/popup-placement', () => {
  it('opens below the word, and above it near the bottom edge', () => {
    expect(placePopup(wordAt(170, 200), VIEW)).toMatchObject({ side: 'below', offset: 226 });
    expect(placePopup(wordAt(170, 500), VIEW)).toMatchObject({ side: 'above', offset: 146 });
  });

  it('stays inside a narrow window on both edges', () => {
    for (const left of [0, 150, 280]) {
      const { left: x, width } = placePopup(wordAt(left, 200), { width: 320, height: 640 });
      expect(x).toBeGreaterThanOrEqual(10);
      expect(x + width).toBeLessThanOrEqual(310);
    }
  });

  it('never grows past the free space', () => {
    const { side, maxHeight } = placePopup(wordAt(100, 120), { width: 380, height: 300 });
    expect(side).toBe('below');
    expect(maxHeight).toBe(300 - 140 - 16);
  });
});
