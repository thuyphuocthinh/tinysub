import {
  computeAnchoredOverlayGeometry,
  computeAnchoredToastGeometry,
  resolveOverlayFrame,
  type AnchorBoxRect,
  type OverlayFrame,
  type OverlayGeometry,
  type OverlayLayoutInput,
  type ToastGeometry,
  type ViewportSize,
} from '../domain/overlay-geometry';

export type { OverlayGeometry, ToastGeometry };

const MIN_VIDEO_WIDTH_PX = 160;
const MIN_VIDEO_HEIGHT_PX = 90;
const MIN_IFRAME_WIDTH_PX = 300;
const MIN_IFRAME_HEIGHT_PX = 170;

function isRenderedElement(element: Element): boolean {
  if (!element.isConnected) return false;
  const style = window.getComputedStyle(element);
  return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
}

function isInViewport(rect: DOMRect): boolean {
  return (
    rect.bottom > 0 &&
    rect.top < window.innerHeight &&
    rect.right > 0 &&
    rect.left < window.innerWidth
  );
}

function toAnchorRect(element: Element | null): AnchorBoxRect | null {
  if (!element || !element.isConnected) return null;
  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  return {
    left: rect.left,
    top: rect.top,
    right: rect.right,
    bottom: rect.bottom,
    width: rect.width,
    height: rect.height,
  };
}

function scoreVideoCandidate(video: HTMLVideoElement): number {
  if (!isRenderedElement(video)) return 0;
  const rect = video.getBoundingClientRect();
  if (rect.width < MIN_VIDEO_WIDTH_PX || rect.height < MIN_VIDEO_HEIGHT_PX) return 0;
  const area = rect.width * rect.height;
  const playingBonus = !video.paused && video.readyState >= 2 ? 4 : 1;
  const visibleBonus = isInViewport(rect) ? 8 : 1;
  return area * playingBonus * visibleBonus;
}

function scoreIframePlayerCandidate(iframe: HTMLIFrameElement): number {
  if (!isRenderedElement(iframe)) return 0;
  const rect = iframe.getBoundingClientRect();
  if (rect.width < MIN_IFRAME_WIDTH_PX || rect.height < MIN_IFRAME_HEIGHT_PX) return 0;
  const aspect = rect.width / rect.height;
  if (aspect < 1.0 || aspect > 3.2) return 0;
  const area = rect.width * rect.height;
  const visibleBonus = isInViewport(rect) ? 8 : 1;
  return area * visibleBonus;
}

export function findActiveVideo(): HTMLVideoElement | null {
  let best: HTMLVideoElement | null = null;
  let bestScore = 0;
  for (const video of document.querySelectorAll('video')) {
    const score = scoreVideoCandidate(video);
    if (score > bestScore) {
      bestScore = score;
      best = video;
    }
  }
  return best;
}

/** Tìm khung video trực tiếp hoặc iframe player nhúng (kể cả khi tạm cuộn khuất để ẩn sub đúng lúc). */
export function findActiveAnchorElement(): Element | null {
  const video = findActiveVideo();
  if (video) return video;

  let bestFrame: HTMLIFrameElement | null = null;
  let bestScore = 0;
  for (const iframe of document.querySelectorAll('iframe')) {
    const score = scoreIframePlayerCandidate(iframe);
    if (score > bestScore) {
      bestScore = score;
      bestFrame = iframe;
    }
  }
  return bestFrame;
}

export function findActiveMedia(): HTMLMediaElement | null {
  const video = findActiveVideo();
  if (video) return video;

  const audios = Array.from(document.querySelectorAll('audio'));
  const playing = audios.find((el) => !el.paused && el.readyState >= 1);
  if (playing) return playing;
  return audios.find((el) => el.readyState >= 1) ?? null;
}

function viewportSize(): ViewportSize {
  return { width: window.innerWidth, height: window.innerHeight };
}

export function computeOverlayGeometry(
  anchor: Element | null,
  input: OverlayLayoutInput,
): OverlayGeometry {
  return computeAnchoredOverlayGeometry(toAnchorRect(anchor), viewportSize(), input);
}

export function findOverlayFrame(): OverlayFrame {
  return resolveOverlayFrame(toAnchorRect(findActiveAnchorElement()), viewportSize());
}

export function computeToastGeometry(anchor: Element | null): ToastGeometry {
  return computeAnchoredToastGeometry(toAnchorRect(anchor), viewportSize());
}
