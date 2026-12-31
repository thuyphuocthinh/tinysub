const MIN_BOTTOM_PX = 16;
const TOP_MARGIN_PX = 96;
const DEFAULT_BOTTOM_PX = 52;
const VIDEO_CONTROL_CLEARANCE_PX = 64;
const MAX_OVERLAY_WIDTH_PX = 760;
const MIN_OVERLAY_WIDTH_PX = 260;

export interface OverlayGeometry {
  readonly leftPx: number;
  readonly maxWidthPx: number;
  readonly bottomPx: number;
}

export interface ToastGeometry {
  readonly leftPx: number;
  readonly topPx: number;
}

export function findActiveVideo(): HTMLVideoElement | null {
  const videos = Array.from(document.querySelectorAll('video'));
  let best: HTMLVideoElement | null = null;
  let bestScore = 0;

  for (const video of videos) {
    const rect = video.getBoundingClientRect();
    if (rect.width < 160 || rect.height < 90) continue;
    const isVisible =
      rect.bottom > 0 &&
      rect.top < window.innerHeight &&
      rect.right > 0 &&
      rect.left < window.innerWidth;
    if (!isVisible) continue;
    const area = rect.width * rect.height;
    const playingBonus = !video.paused && video.readyState >= 2 ? 4 : 1;
    const score = area * playingBonus;
    if (score > bestScore) {
      bestScore = score;
      best = video;
    }
  }
  return best;
}

export function findActiveMedia(): HTMLMediaElement | null {
  const video = findActiveVideo();
  if (video) return video;

  const audios = Array.from(document.querySelectorAll('audio'));
  const playing = audios.find((el) => !el.paused && el.readyState >= 1);
  if (playing) return playing;
  return audios.find((el) => el.readyState >= 1) ?? null;
}

export function computeOverlayGeometry(
  video: HTMLVideoElement | null,
  dragOffsetX: number,
  dragOffsetY: number,
): OverlayGeometry {
  let centerX = window.innerWidth / 2;
  let maxWidth = Math.min(window.innerWidth * 0.82, MAX_OVERLAY_WIDTH_PX);
  let baseBottom = DEFAULT_BOTTOM_PX;

  if (video) {
    const rect = video.getBoundingClientRect();
    centerX = rect.left + rect.width / 2;
    maxWidth = Math.max(MIN_OVERLAY_WIDTH_PX, Math.min(rect.width - 36, MAX_OVERLAY_WIDTH_PX));
    if (rect.bottom <= window.innerHeight) {
      baseBottom = Math.max(
        MIN_BOTTOM_PX,
        window.innerHeight - rect.bottom + VIDEO_CONTROL_CLEARANCE_PX,
      );
    }
  }

  const halfWidth = maxWidth / 2;
  const clampedX = Math.max(
    halfWidth + 8,
    Math.min(window.innerWidth - halfWidth - 8, centerX + dragOffsetX),
  );
  const maxBottom = Math.max(MIN_BOTTOM_PX, window.innerHeight - TOP_MARGIN_PX);
  const clampedBottom = Math.max(MIN_BOTTOM_PX, Math.min(maxBottom, baseBottom + dragOffsetY));

  return {
    leftPx: Math.round(clampedX),
    maxWidthPx: Math.round(maxWidth),
    bottomPx: Math.round(clampedBottom),
  };
}

export function computeToastGeometry(video: HTMLVideoElement | null): ToastGeometry {
  if (!video) return { leftPx: Math.round(window.innerWidth / 2), topPx: 24 };
  const rect = video.getBoundingClientRect();
  return {
    leftPx: Math.round(rect.left + rect.width / 2),
    topPx: Math.round(Math.max(16, Math.min(window.innerHeight - 60, rect.top + 18))),
  };
}
