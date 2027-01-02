export interface PopupPlacement {
  readonly side: 'above' | 'below';
  readonly left: number;
  /** Tính từ mép trên cửa sổ khi ở dưới từ, từ mép dưới khi ở trên từ. */
  readonly offset: number;
  readonly width: number;
  readonly maxHeight: number;
}

const GAP = 6;
const MARGIN = 10;
const MAX_WIDTH = 300;
const MAX_HEIGHT = 340;
/** Dưới từ còn từng này chỗ thì khỏi lật lên trên. */
const COMFORTABLE_HEIGHT = 250;

/** Chọn phía theo chỗ trống, không theo chiều cao khung: nội dung tới sau không làm khung nhảy chỗ. */
export function placePopup(
  anchor: Pick<DOMRect, 'top' | 'bottom' | 'left' | 'width'>,
  view: { readonly width: number; readonly height: number },
): PopupPlacement {
  const below = view.height - anchor.bottom - GAP - MARGIN;
  const above = anchor.top - GAP - MARGIN;
  const side = below >= COMFORTABLE_HEIGHT || below >= above ? 'below' : 'above';
  const width = Math.min(MAX_WIDTH, view.width - MARGIN * 2);
  const centred = anchor.left + anchor.width / 2 - width / 2;
  return {
    side,
    left: Math.max(MARGIN, Math.min(centred, view.width - MARGIN - width)),
    offset: (side === 'below' ? anchor.bottom : view.height - anchor.top) + GAP,
    width,
    maxHeight: Math.max(0, Math.min(MAX_HEIGHT, side === 'below' ? below : above)),
  };
}
