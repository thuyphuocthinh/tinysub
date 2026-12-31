const POSITION_STORAGE_KEY = 'tinysub_overlay_position';
const STEP_PX = 16;
const LARGE_STEP_PX = 64;

const KEY_DIRECTIONS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
};

/** Độ lệch của khung phụ đề khỏi vị trí mặc định: kéo chuột, phím mũi tên, và nhớ qua lần tải trang. */
export class OverlayDrag {
  private x = 0;
  private y = 0;
  private touched = false;

  constructor(private readonly onMove: () => void) {
    void this.restore();
  }

  get offsetX(): number {
    return this.x;
  }

  get offsetY(): number {
    return this.y;
  }

  get isMoved(): boolean {
    return this.x !== 0 || this.y !== 0;
  }

  reset(): void {
    this.moveTo(0, 0);
    void this.save();
  }

  attach(box: HTMLElement): void {
    let origin: { readonly x: number; readonly y: number } | null = null;
    // Bấm chuột vào khung không được lấy focus khỏi trình phát, nếu không phím tắt của video ngừng chạy.
    box.addEventListener('mousedown', (event) => event.preventDefault());
    box.addEventListener('pointerdown', (event) => {
      origin = { x: event.clientX - this.x, y: event.clientY + this.y };
      box.setPointerCapture(event.pointerId);
    });
    box.addEventListener('pointermove', (event) => {
      if (origin) this.moveTo(event.clientX - origin.x, origin.y - event.clientY);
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
    const [prevX, prevY] = [this.x, this.y];
    const before = box.getBoundingClientRect();
    this.moveTo(prevX + direction[0] * step, prevY + direction[1] * step);
    const after = box.getBoundingClientRect();
    // Đã chạm mép: không cộng dồn, để bấm ngược lại là khung di chuyển ngay.
    if (after.left === before.left && after.top === before.top) this.moveTo(prevX, prevY);
    void this.save();
  }

  private moveTo(x: number, y: number): void {
    this.touched = true;
    this.x = x;
    this.y = y;
    this.onMove();
  }

  private async restore(): Promise<void> {
    try {
      const stored = await chrome.storage.local.get(POSITION_STORAGE_KEY);
      const saved = stored[POSITION_STORAGE_KEY] as { x?: unknown; y?: unknown } | undefined;
      if (this.touched || !Number.isFinite(saved?.x) || !Number.isFinite(saved?.y)) return;
      this.x = Number(saved?.x);
      this.y = Number(saved?.y);
      this.onMove();
    } catch (error: unknown) {
      console.warn('TinySub overlay position not restored:', error);
    }
  }

  private async save(): Promise<void> {
    try {
      await chrome.storage.local.set({ [POSITION_STORAGE_KEY]: { x: this.x, y: this.y } });
    } catch (error: unknown) {
      console.warn('TinySub overlay position not saved:', error);
    }
  }
}
