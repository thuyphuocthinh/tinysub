import { describe, expect, it } from 'vitest';
import {
  computeAnchoredOverlayGeometry,
  computeAnchoredToastGeometry,
  EMPTY_STABLE_SIZE,
  holdStableSize,
  type AnchorBoxRect,
  type ViewportSize,
} from '../overlay-geometry';

const VIEWPORT: ViewportSize = { width: 1280, height: 800 };

function makeRect(left: number, top: number, width: number, height: number): AnchorBoxRect {
  return { left, top, width, height, right: left + width, bottom: top + height };
}

describe('domain/overlay-geometry', () => {
  it('anchors subtitle inside video and tracks scroll 1:1', () => {
    const initialVideo = makeRect(60, 80, 800, 450); // bottom = 530
    const g1 = computeAnchoredOverlayGeometry(initialVideo, VIEWPORT, 0, 0);
    expect(g1.visible).toBe(true);
    expect(g1.leftPx).toBe(460);
    expect(g1.bottomPx).toBe(800 - 530 + 56);

    const scrolledVideo = makeRect(60, -120, 800, 450); // scrolled down 200px, bottom = 330
    const g2 = computeAnchoredOverlayGeometry(scrolledVideo, VIEWPORT, 0, 0);
    expect(g2.visible).toBe(true);
    expect(g2.bottomPx).toBe(g1.bottomPx + 200);
  });

  it('keeps the whole box inside the video, padding and border included', () => {
    const boxWidth = (videoWidth: number): number =>
      computeAnchoredOverlayGeometry(makeRect(0, 0, videoWidth, 500), VIEWPORT, 0, 0).maxWidthPx + 38;
    expect(boxWidth(420)).toBeLessThanOrEqual(420);
    expect(boxWidth(640)).toBeLessThanOrEqual(640);
    expect(boxWidth(1100)).toBe(798);
  });

  it('hides overlay and toast when video is scrolled off-screen instead of floating over page', () => {
    const scrolledAbove = makeRect(60, -430, 800, 450); // only 20px visible
    expect(computeAnchoredOverlayGeometry(scrolledAbove, VIEWPORT, 0, 0).visible).toBe(false);
    expect(computeAnchoredToastGeometry(scrolledAbove, VIEWPORT).visible).toBe(false);

    const scrolledBelow = makeRect(60, 780, 800, 450); // only 20px visible
    expect(computeAnchoredOverlayGeometry(scrolledBelow, VIEWPORT, 0, 0).visible).toBe(false);
  });

  it('clamps cleanly inside tall video extending past viewport bottom and preserves drag offset', () => {
    const tallVideo = makeRect(40, 100, 900, 850); // bottom = 950 > 800
    const geo = computeAnchoredOverlayGeometry(tallVideo, VIEWPORT, 40, 60);
    expect(geo.visible).toBe(true);
    expect(geo.bottomPx).toBeGreaterThanOrEqual(16);
    expect(geo.leftPx).toBe(530);
  });

  it('grows the held box instantly but only shrinks height after it stays unneeded', () => {
    const grown = holdStableSize(EMPTY_STABLE_SIZE, 600, 110, 1_000);
    expect(grown).toEqual({ widthPx: 600, heightPx: 110, heightNeededAtMs: 1_000 });

    const shortLine = holdStableSize(grown, 300, 54, 3_000);
    expect(shortLine).toMatchObject({ widthPx: 600, heightPx: 110 });
    const neededAgain = holdStableSize(shortLine, 640, 110, 5_000);
    expect(neededAgain).toEqual({ widthPx: 640, heightPx: 110, heightNeededAtMs: 5_000 });

    expect(holdStableSize(neededAgain, 300, 54, 10_999).heightPx).toBe(110);
    expect(holdStableSize(neededAgain, 300, 54, 11_000)).toMatchObject({ widthPx: 640, heightPx: 54 });
  });

  it('falls back to viewport bottom only on audio-only pages with no anchor element', () => {
    const audioOnly = computeAnchoredOverlayGeometry(null, VIEWPORT, 0, 0);
    expect(audioOnly.visible).toBe(true);
    expect(audioOnly.leftPx).toBe(640);
    expect(audioOnly.bottomPx).toBe(52);
  });
});
