const MIN_BOTTOM_PX = 16;
const MIN_TOP_PX = 12;
const DEFAULT_BOTTOM_PX = 52;
const VIDEO_CONTROL_CLEARANCE_PX = 56;
const VIDEO_EDGE_PADDING_PX = 12;
const MIN_OVERLAY_HEIGHT_PX = 52;
const MAX_OVERLAY_WIDTH_PX = 760;
const MIN_OVERLAY_WIDTH_PX = 240;
/** Phần đệm và viền hai bên của .ts-box, nằm ngoài max-width của nội dung. */
const BOX_CHROME_WIDTH_PX = 38;
const MAX_BOX_WIDTH_PX = MAX_OVERLAY_WIDTH_PX + BOX_CHROME_WIDTH_PX;
const MIN_VISIBLE_ANCHOR_HEIGHT_PX = 64;
const MIN_VISIBLE_ANCHOR_WIDTH_PX = 140;
const SHRINK_HOLD_MS = 6_000;

export interface ViewportSize {
  readonly width: number;
  readonly height: number;
}

export interface AnchorBoxRect {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
}

export interface OverlayGeometry {
  readonly visible: boolean;
  readonly leftPx: number;
  readonly maxWidthPx: number;
  readonly bottomPx: number;
}

/** Kích thước nội dung đang được giữ để khung không co giãn theo từng từ. */
export interface StableBoxSize {
  readonly widthPx: number;
  readonly heightPx: number;
  readonly heightNeededAtMs: number;
}

export const EMPTY_STABLE_SIZE: StableBoxSize = { widthPx: 0, heightPx: 0, heightNeededAtMs: 0 };

export interface ToastGeometry {
  readonly visible: boolean;
  readonly leftPx: number;
  readonly topPx: number;
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.max(min, Math.min(max, value));
}

/** Nở ra ngay khi cần; bề rộng giữ nguyên, chiều cao chỉ thu lại khi đã thừa liên tục một lúc. */
export function holdStableSize(
  held: StableBoxSize,
  contentWidthPx: number,
  contentHeightPx: number,
  nowMs: number,
): StableBoxSize {
  const widthPx = Math.max(held.widthPx, contentWidthPx);
  const stillNeeded = contentHeightPx >= held.heightPx;
  if (stillNeeded || nowMs - held.heightNeededAtMs >= SHRINK_HOLD_MS) {
    return { widthPx, heightPx: contentHeightPx, heightNeededAtMs: nowMs };
  }
  return { ...held, widthPx };
}

function computeViewportFallbackGeometry(
  viewport: ViewportSize,
  dragOffsetX: number,
  dragOffsetY: number,
): OverlayGeometry {
  const boxWidth = Math.max(
    MIN_OVERLAY_WIDTH_PX,
    Math.min(viewport.width * 0.82, MAX_BOX_WIDTH_PX),
  );
  const halfWidth = boxWidth / 2;
  const clampedX = clamp(
    viewport.width / 2 + dragOffsetX,
    halfWidth + 8,
    viewport.width - halfWidth - 8,
  );
  const clampedBottom = clamp(
    DEFAULT_BOTTOM_PX + dragOffsetY,
    MIN_BOTTOM_PX,
    Math.max(MIN_BOTTOM_PX, viewport.height - MIN_OVERLAY_HEIGHT_PX - MIN_TOP_PX),
  );
  return {
    visible: true,
    leftPx: Math.round(clampedX),
    maxWidthPx: Math.round(boxWidth - BOX_CHROME_WIDTH_PX),
    bottomPx: Math.round(clampedBottom),
  };
}

export function computeAnchoredOverlayGeometry(
  anchor: AnchorBoxRect | null,
  viewport: ViewportSize,
  dragOffsetX: number,
  dragOffsetY: number,
): OverlayGeometry {
  if (!anchor) {
    return computeViewportFallbackGeometry(viewport, dragOffsetX, dragOffsetY);
  }

  const visTop = Math.max(0, anchor.top);
  const visBottom = Math.min(viewport.height, anchor.bottom);
  const visLeft = Math.max(0, anchor.left);
  const visRight = Math.min(viewport.width, anchor.right);
  const visHeight = visBottom - visTop;
  const visWidth = visRight - visLeft;

  if (visHeight < MIN_VISIBLE_ANCHOR_HEIGHT_PX || visWidth < MIN_VISIBLE_ANCHOR_WIDTH_PX) {
    return { visible: false, leftPx: 0, maxWidthPx: MIN_OVERLAY_WIDTH_PX, bottomPx: 0 };
  }

  const availableWidth = Math.min(anchor.width, viewport.width) - 32;
  const boxWidth = clamp(availableWidth, MIN_OVERLAY_WIDTH_PX, MAX_BOX_WIDTH_PX);
  const halfWidth = boxWidth / 2;
  const centerX = anchor.left + anchor.width / 2;
  const minX = Math.max(8, anchor.left + 8) + halfWidth;
  const maxX = Math.min(viewport.width - 8, anchor.right - 8) - halfWidth;
  const clampedX = maxX >= minX ? clamp(centerX + dragOffsetX, minX, maxX) : centerX;

  const anchorBottom = viewport.height - anchor.bottom + VIDEO_CONTROL_CLEARANCE_PX;
  const minBottom = Math.max(MIN_BOTTOM_PX, viewport.height - anchor.bottom + VIDEO_EDGE_PADDING_PX);
  const maxBottom = Math.min(
    viewport.height - MIN_TOP_PX - MIN_OVERLAY_HEIGHT_PX,
    viewport.height - anchor.top - MIN_OVERLAY_HEIGHT_PX,
  );
  const clampedBottom = clamp(anchorBottom + dragOffsetY, minBottom, Math.max(minBottom, maxBottom));

  return {
    visible: true,
    leftPx: Math.round(clampedX),
    maxWidthPx: Math.round(boxWidth - BOX_CHROME_WIDTH_PX),
    bottomPx: Math.round(clampedBottom),
  };
}

export function computeAnchoredToastGeometry(
  anchor: AnchorBoxRect | null,
  viewport: ViewportSize,
): ToastGeometry {
  if (!anchor) {
    return { visible: true, leftPx: Math.round(viewport.width / 2), topPx: 24 };
  }
  const visHeight = Math.min(viewport.height, anchor.bottom) - Math.max(0, anchor.top);
  if (visHeight < MIN_VISIBLE_ANCHOR_HEIGHT_PX) {
    return { visible: false, leftPx: 0, topPx: 0 };
  }
  const centerX = clamp(anchor.left + anchor.width / 2, 80, viewport.width - 80);
  const topPx = clamp(anchor.top + 18, 16, Math.max(16, viewport.height - 60));
  return { visible: true, leftPx: Math.round(centerX), topPx: Math.round(topPx) };
}
