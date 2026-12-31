export interface IdleTimerOptions {
  readonly delayMs: number;
  /** Video đang tạm dừng: người dùng có thể đang đọc nên chưa được ẩn. */
  readonly isPaused: () => boolean;
  readonly onIdle: () => void;
}

/** Báo im lặng khi nội dung không đổi đủ lâu, bỏ qua các sự kiện trùng mà ASR vẫn gửi. */
export class IdleTimer {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private lastKey: string | null = null;

  constructor(private readonly options: IdleTimerOptions) {}

  /** Trả về false nếu nội dung giống hệt lần trước. */
  touch(key: string): boolean {
    if (key === this.lastKey) return false;
    this.lastKey = key;
    this.restart();
    return true;
  }

  restart(): void {
    this.clear();
    this.timer = setTimeout(() => {
      this.timer = null;
      if (this.options.isPaused()) this.restart();
      else this.options.onIdle();
    }, this.options.delayMs);
  }

  stop(): void {
    this.clear();
    this.lastKey = null;
  }

  private clear(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }
}
