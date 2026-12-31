/** Giữ độ lệch do người dùng kéo khung phụ đề khỏi vị trí mặc định. */
export class OverlayDrag {
  private x = 0;
  private y = 0;

  constructor(private readonly onMove: () => void) {}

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
    this.x = 0;
    this.y = 0;
    this.onMove();
  }

  attach(box: HTMLElement): void {
    let origin: { readonly x: number; readonly y: number } | null = null;
    box.addEventListener('pointerdown', (event) => {
      origin = { x: event.clientX - this.x, y: event.clientY + this.y };
      box.setPointerCapture(event.pointerId);
    });
    box.addEventListener('pointermove', (event) => {
      if (!origin) return;
      this.x = event.clientX - origin.x;
      this.y = origin.y - event.clientY;
      this.onMove();
    });
    const endDrag = (): void => {
      origin = null;
    };
    box.addEventListener('pointerup', endDrag);
    box.addEventListener('pointercancel', endDrag);
  }
}
