import type { BoxPosition, OverlayFrame } from '../domain/overlay-geometry';

const POSITION_STORAGE_KEY = 'tinysub_overlay_position';
const STEP_PX = 16;
const LARGE_STEP_PX = 64;

const KEY_DIRECTIONS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
};

/** Bản cũ lưu khoảng kéo bằng px tính từ vị trí mặc định. */
interface SavedPosition {
  readonly xRatio?: unknown;
  readonly bottomRatio?: unknown;
  readonly x?: unknown;
  readonly y?: unknown;
}

/** TinySub vừa được cập nhật hoặc tải lại: khung đang nằm trên trang không còn nối với app nữa. */
function isDisconnected(): boolean {
  return !chrome.runtime?.id;
}

function shift(from: BoxPosition, frame: OverlayFrame, rightPx: number, upPx: number): BoxPosition {
  return { x: from.x + rightPx / frame.widthPx, bottom: from.bottom + upPx / frame.heightPx };
}

function defaultPosition(frame: OverlayFrame): BoxPosition {
  return { x: 0.5, bottom: frame.defaultBottomPx / frame.heightPx };
}

/** Vị trí khung phụ đề trên video: kéo chuột, phím mũi tên, và nhớ qua lần tải trang. */
export class OverlayDrag {
  private moved: BoxPosition | null = null;
  private touched = false;

  constructor(
    private readonly onMove: () => void,
    private readonly findFrame: () => OverlayFrame,
    private readonly onDisconnected: () => void,
  ) {
    void this.restore();
  }

  /** `null`: đang ở vị trí mặc định. */
  get position(): BoxPosition | null {
    return this.moved;
  }

  reset(): void {
    this.moveTo(null);
    void this.save();
  }

  attach(box: HTMLElement): void {
    let origin: { readonly x: number; readonly y: number; readonly from: BoxPosition } | null = null;
    // Bấm chuột vào khung không được lấy focus khỏi trình phát, nếu không phím tắt của video ngừng chạy.
    box.addEventListener('mousedown', (event) => event.preventDefault());
    box.addEventListener('pointerdown', (event) => {
      const from = this.moved ?? defaultPosition(this.findFrame());
      origin = { x: event.clientX, y: event.clientY, from };
      box.setPointerCapture(event.pointerId);
    });
    box.addEventListener('pointermove', (event) => {
      if (!origin) return;
      const [rightPx, upPx] = [event.clientX - origin.x, origin.y - event.clientY];
      this.moveTo(shift(origin.from, this.findFrame(), rightPx, upPx));
    });
    const endDrag = (): void => {
      if (origin && this.touched) void this.save();
      origin = null;
    };
    box.addEventListener('pointerup', endDrag);
    box.addEventListener('pointercancel', endDrag);
    box.addEventListener('keydown', (event) => this.handleKey(box, event));
  }

  private handleKey(box: HTMLElement, event: KeyboardEvent): void {
    const direction = KEY_DIRECTIONS[event.key];
    if (!direction || event.altKey || event.ctrlKey || event.metaKey) return;
    // Trình phát cũng dùng phím mũi tên để tua và chỉnh âm lượng.
    event.preventDefault();
    event.stopPropagation();
    const step = event.shiftKey ? LARGE_STEP_PX : STEP_PX;
    const frame = this.findFrame();
    const previous = this.moved;
    const before = box.getBoundingClientRect();
    const from = previous ?? defaultPosition(frame);
    this.moveTo(shift(from, frame, direction[0] * step, direction[1] * step));
    const after = box.getBoundingClientRect();
    // Đã chạm mép: không cộng dồn, để bấm ngược lại là khung di chuyển ngay.
    if (after.left === before.left && after.top === before.top) this.moveTo(previous);
    void this.save();
  }

  private moveTo(position: BoxPosition | null): void {
    this.touched = true;
    this.moved = position;
    this.onMove();
  }

  private async restore(): Promise<void> {
    try {
      const stored = await chrome.storage.local.get(POSITION_STORAGE_KEY);
      const saved = stored[POSITION_STORAGE_KEY] as SavedPosition | null | undefined;
      if (this.touched || !saved) return;
      const { xRatio, bottomRatio, x, y } = saved;
      if (Number.isFinite(xRatio) && Number.isFinite(bottomRatio)) {
        this.moved = { x: Number(xRatio), bottom: Number(bottomRatio) };
      } else if (Number.isFinite(x) && Number.isFinite(y) && (x !== 0 || y !== 0)) {
        const frame = this.findFrame();
        this.moved = shift(defaultPosition(frame), frame, Number(x), Number(y));
        void this.save();
      } else return;
      this.onMove();
    } catch (error: unknown) {
      console.warn('TinySub overlay position not restored:', error);
    }
  }

  private async save(): Promise<void> {
    if (isDisconnected()) {
      this.onDisconnected();
      return;
    }
    const saved = this.moved && { xRatio: this.moved.x, bottomRatio: this.moved.bottom };
    try {
      await chrome.storage.local.set({ [POSITION_STORAGE_KEY]: saved });
    } catch (error: unknown) {
      console.warn('TinySub overlay position not saved:', error);
    }
  }
}
