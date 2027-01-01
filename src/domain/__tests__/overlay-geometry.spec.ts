import { describe, expect, it } from 'vitest';
import {
  computeAnchoredOverlayGeometry,
  computeAnchoredToastGeometry,
  computeCaptionScale,
  EMPTY_STABLE_SIZE,
  holdStableSize,
  type AnchorBoxRect,
  type ViewportSize,
} from '../overlay-geometry';

const VIEWPORT: ViewportSize = { width: 1280, height: 800 };
const DEFAULTS = { position: null, fontSizePx: 20, boxHeightPx: 0 } as const;

function makeRect(left: number, top: number, width: number, height: number): AnchorBoxRect {
  return { left, top, width, height, right: left + width, bottom: top + height };
}

describe('domain/overlay-geometry', () => {
  it('anchors subtitle inside video and tracks scroll 1:1', () => {
    const initialVideo = makeRect(60, 80, 800, 450); // bottom = 530
    const g1 = computeAnchoredOverlayGeometry(initialVideo, VIEWPORT, DEFAULTS);
    expect(g1.visible).toBe(true);
    expect(g1.leftPx).toBe(460);
    expect(g1.bottomPx).toBe(800 - 530 + 56);

    const scrolledVideo = makeRect(60, -120, 800, 450); // scrolled down 200px, bottom = 330
    const g2 = computeAnchoredOverlayGeometry(scrolledVideo, VIEWPORT, DEFAULTS);
    expect(g2.visible).toBe(true);
    expect(g2.bottomPx).toBe(g1.bottomPx + 200);
  });

  it('keeps the whole box inside the video, padding and border included', () => {
    const boxWidth = (videoWidth: number): number =>
      computeAnchoredOverlayGeometry(makeRect(0, 0, videoWidth, 500), VIEWPORT, DEFAULTS).maxWidthPx + 38;
    expect(boxWidth(420)).toBeLessThanOrEqual(420);
    expect(boxWidth(640)).toBeLessThanOrEqual(640);
    expect(boxWidth(1100)).toBe(798);
  });

  it('hides overlay and toast when video is scrolled off-screen instead of floating over page', () => {
    const scrolledAbove = makeRect(60, -430, 800, 450); // only 20px visible
    expect(computeAnchoredOverlayGeometry(scrolledAbove, VIEWPORT, DEFAULTS).visible).toBe(false);
    expect(computeAnchoredToastGeometry(scrolledAbove, VIEWPORT).visible).toBe(false);

    const scrolledBelow = makeRect(60, 780, 800, 450); // only 20px visible
    expect(computeAnchoredOverlayGeometry(scrolledBelow, VIEWPORT, DEFAULTS).visible).toBe(false);
  });

  it('clamps cleanly inside tall video extending past viewport bottom and preserves drag offset', () => {
    const tallVideo = makeRect(40, 100, 900, 850); // bottom = 950 > 800
    const geo = computeAnchoredOverlayGeometry(tallVideo, VIEWPORT, {
      ...DEFAULTS,
      position: { x: 0.5 + 40 / 900, bottom: 0.2 },
    });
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
    const audioOnly = computeAnchoredOverlayGeometry(null, VIEWPORT, DEFAULTS);
    expect(audioOnly.visible).toBe(true);
    expect(audioOnly.leftPx).toBe(640);
    expect(audioOnly.bottomPx).toBe(52);
  });

  it('grows text with the video, and keeps the chosen size on small or tall ones', () => {
    expect(computeCaptionScale(640, 360)).toBe(1);
    expect(computeCaptionScale(960, 540)).toBe(1);
    expect(computeCaptionScale(1920, 1080)).toBeCloseTo(1.6);
    expect(computeCaptionScale(3840, 2160)).toBe(1.8);
    expect(computeCaptionScale(506, 900)).toBe(1);

    const screen = { width: 1920, height: 1080 };
    const full = computeAnchoredOverlayGeometry(makeRect(0, 0, 1920, 1080), screen, DEFAULTS);
    expect(full).toMatchObject({ fontSizePx: 32, maxWidthPx: 1216, translatedEm: 1 });
  });

  it('shrinks only the translated line on narrow videos so a long page still fits two lines', () => {
    const geo = computeAnchoredOverlayGeometry(makeRect(0, 0, 640, 360), VIEWPORT, DEFAULTS);
    expect(geo.fontSizePx).toBe(20);
    expect(geo.translatedEm).toBe(0.88);
  });

  it('keeps a dragged box at the same place on the video when going fullscreen', () => {
    const input = { ...DEFAULTS, position: { x: 0.5, bottom: 0.3 } };
    const small = computeAnchoredOverlayGeometry(makeRect(160, 40, 960, 540), VIEWPORT, input);
    const screen = { width: 1920, height: 1080 };
    const full = computeAnchoredOverlayGeometry(makeRect(0, 0, 1920, 1080), screen, input);
    expect((small.bottomPx - (800 - 580)) / 540).toBeCloseTo(0.3);
    expect(full.bottomPx / 1080).toBeCloseTo(0.3);

    const tooHigh = { ...input, position: { x: 0.5, bottom: 2 }, boxHeightPx: 200 };
    const top = computeAnchoredOverlayGeometry(makeRect(0, 0, 1920, 1080), screen, tooHigh);
    expect(top.bottomPx + 200).toBeLessThanOrEqual(1080);
  });
});
