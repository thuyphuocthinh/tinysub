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
/** Một trang bản dịch dài nhất (130 ký tự) vừa hai dòng ở bề rộng này. */
const TRANSLATED_PAGE_EM = 33;
const MIN_TRANSLATED_EM = 0.88;
/** Video cao tới mức này thì dùng đúng cỡ chữ đã chọn; cao gấp đôi thì chữ to gấp 1,6. */
const BASE_VIDEO_HEIGHT_PX = 540;
const SCALE_PER_BASE_HEIGHT = 0.6;
const MAX_CAPTION_SCALE = 1.8;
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
  readonly fontSizePx: number;
  readonly scale: number;
  /** Cỡ dòng dịch so với cỡ chữ của khung; nhỏ hơn 1 khi video hẹp. */
  readonly translatedEm: number;
}

/** Chỗ người dùng đã kéo tới, tính theo tỉ lệ khung video để đúng ở mọi kích thước. */
export interface BoxPosition {
  readonly x: number;
  readonly bottom: number;
}

export interface OverlayFrame {
  readonly widthPx: number;
  readonly heightPx: number;
  readonly defaultBottomPx: number;
}

export interface OverlayLayoutInput {
  /** `null`: chưa kéo đi đâu. */
  readonly position: BoxPosition | null;
  readonly fontSizePx: number;
  readonly boxHeightPx: number;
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

/** Video dọc thì bề ngang mới là thứ giới hạn chữ, nên tính theo khung 16:9 nằm vừa bên trong. */
export function computeCaptionScale(widthPx: number, heightPx: number): number {
  const effectiveHeight = Math.min(heightPx, (widthPx * 9) / 16);
  const extra = (effectiveHeight - BASE_VIDEO_HEIGHT_PX) / BASE_VIDEO_HEIGHT_PX;
  return clamp(1 + extra * SCALE_PER_BASE_HEIGHT, 1, MAX_CAPTION_SCALE);
}

/** Khung chứa phụ đề: video, hoặc cả cửa sổ khi trang chỉ có âm thanh. */
export function resolveOverlayFrame(
  anchor: AnchorBoxRect | null,
  viewport: ViewportSize,
): OverlayFrame {
  if (anchor) {
    const { width, height } = anchor;
    return { widthPx: width, heightPx: height, defaultBottomPx: VIDEO_CONTROL_CLEARANCE_PX };
  }
  return { widthPx: viewport.width, heightPx: viewport.height, defaultBottomPx: DEFAULT_BOTTOM_PX };
}

function computeText(
  availableBoxPx: number,
  chosenFontPx: number,
  scale: number,
): Pick<OverlayGeometry, 'fontSizePx' | 'scale' | 'translatedEm' | 'maxWidthPx'> {
  const wantedPx = Math.max(MAX_OVERLAY_WIDTH_PX, chosenFontPx * TRANSLATED_PAGE_EM) * scale;
  const boxWidth = clamp(availableBoxPx, MIN_OVERLAY_WIDTH_PX, wantedPx + BOX_CHROME_WIDTH_PX);
  const maxWidthPx = Math.round(boxWidth - BOX_CHROME_WIDTH_PX);
  const fontSizePx = Math.round(chosenFontPx * scale);
  const fitting = maxWidthPx / (fontSizePx * TRANSLATED_PAGE_EM);
  const translatedEm = Number(clamp(fitting, MIN_TRANSLATED_EM, 1).toFixed(2));
  return { fontSizePx, scale, translatedEm, maxWidthPx };
}

function computeViewportFallbackGeometry(
  viewport: ViewportSize,
  { position, fontSizePx, boxHeightPx }: OverlayLayoutInput,
): OverlayGeometry {
  const text = computeText(viewport.width * 0.82, fontSizePx, 1);
  const halfWidth = (text.maxWidthPx + BOX_CHROME_WIDTH_PX) / 2;
  const leftPx = clamp(
    (position?.x ?? 0.5) * viewport.width,
    halfWidth + 8,
    viewport.width - halfWidth - 8,
  );
  const bottomPx = clamp(
    position ? position.bottom * viewport.height : DEFAULT_BOTTOM_PX,
    MIN_BOTTOM_PX,
    viewport.height - Math.max(MIN_OVERLAY_HEIGHT_PX, boxHeightPx) - MIN_TOP_PX,
  );
  return { visible: true, ...text, leftPx: Math.round(leftPx), bottomPx: Math.round(bottomPx) };
}

export function computeAnchoredOverlayGeometry(
  anchor: AnchorBoxRect | null,
  viewport: ViewportSize,
  input: OverlayLayoutInput,
): OverlayGeometry {
  if (!anchor) return computeViewportFallbackGeometry(viewport, input);

  const visHeight = Math.min(viewport.height, anchor.bottom) - Math.max(0, anchor.top);
  const visWidth = Math.min(viewport.width, anchor.right) - Math.max(0, anchor.left);
  const scale = computeCaptionScale(anchor.width, anchor.height);
  const availableWidth = Math.min(anchor.width, viewport.width) - 32;
  const text = computeText(availableWidth, input.fontSizePx, scale);
  if (visHeight < MIN_VISIBLE_ANCHOR_HEIGHT_PX || visWidth < MIN_VISIBLE_ANCHOR_WIDTH_PX) {
    return { visible: false, ...text, leftPx: 0, bottomPx: 0 };
  }

  const halfWidth = (text.maxWidthPx + BOX_CHROME_WIDTH_PX) / 2;
  const centerX = anchor.left + anchor.width / 2;
  const wantedX = anchor.left + anchor.width * (input.position?.x ?? 0.5);
  const minX = Math.max(8, anchor.left + 8) + halfWidth;
  const maxX = Math.min(viewport.width - 8, anchor.right - 8) - halfWidth;
  const leftPx = maxX >= minX ? clamp(wantedX, minX, maxX) : centerX;

  const videoBottom = viewport.height - anchor.bottom;
  const { position } = input;
  const fromVideoBottom = position ? position.bottom * anchor.height : VIDEO_CONTROL_CLEARANCE_PX;
  const minBottom = Math.max(MIN_BOTTOM_PX, videoBottom + VIDEO_EDGE_PADDING_PX);
  const boxHeight = Math.max(MIN_OVERLAY_HEIGHT_PX, input.boxHeightPx);
  const maxBottom = viewport.height - boxHeight - Math.max(MIN_TOP_PX, anchor.top);
  const bottomPx = clamp(videoBottom + fromVideoBottom, minBottom, maxBottom);

  return { visible: true, ...text, leftPx: Math.round(leftPx), bottomPx: Math.round(bottomPx) };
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
