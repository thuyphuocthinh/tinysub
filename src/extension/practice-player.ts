/** Phát một câu khi người học bấm nghe, chạy ngay cạnh video để dừng đúng lúc hết câu. */
import type { PracticeEvent, PracticePhase, PracticePlan, PracticeRate } from '../domain/practice';

const CHECK_MS = 100;
/** Dừng một nhịp trước khi nhảy, để câu đang nghe dở không bị ghi nhầm sang mốc của câu luyện. */
const SETTLE_MS = 350;
/** Gần hết câu chừng này thì dừng luôn, chờ thêm sẽ lẹm sang câu sau. */
const CLOSE_ENOUGH_MS = 10;
/** Trình phát có thể tự nhích vị trí một chút; xa hơn mức này mới là người xem tua. */
const SEEK_SLACK_SEC = 1;
const WATCHED_EVENTS = ['play', 'pause', 'seeking', 'emptied'] as const;

export class PracticePlayer {
  private readonly before: { readonly time: number; readonly rate: number; readonly paused: boolean };
  private readonly readyAt: number;
  private plan: PracticePlan | null = null;
  private playing = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private active = true;

  constructor(
    private readonly media: HTMLMediaElement,
    private readonly report: (event: PracticeEvent) => void,
  ) {
    this.before = { time: media.currentTime, rate: media.playbackRate, paused: media.paused };
    this.readyAt = media.paused ? 0 : Date.now() + SETTLE_MS;
    for (const type of WATCHED_EVENTS) media.addEventListener(type, this.handleMediaEvent);
    media.pause();
  }

  play(plan: PracticePlan): void {
    if (!this.active) return;
    this.clearTimer();
    this.plan = plan;
    this.reportPhase('line');
    this.timer = setTimeout(() => this.playLine(), Math.max(0, this.readyAt - Date.now()));
  }

  stop(): void {
    if (!this.active) return;
    this.clearTimer();
    this.playing = false;
    this.media.pause();
    this.reportPhase('idle');
  }

  setRate(rate: PracticeRate): void {
    if (!this.active || !this.plan) return;
    this.plan = { ...this.plan, rate };
    if (this.playing) this.media.playbackRate = rate;
  }

  /** Trả video về đúng chỗ người xem đang xem trước khi luyện. */
  leave(): void {
    if (!this.active) return;
    this.release();
    this.restorePlace();
  }

  private restorePlace(): void {
    this.media.currentTime = this.before.time;
    if (this.before.paused) this.media.pause();
    else this.media.play().catch((error: unknown) => console.warn('TinySub resume skipped:', error));
  }

  private reportPhase(phase: PracticePhase): void {
    this.report({ type: 'phase', phase });
  }

  private playLine(): void {
    if (!this.plan) return;
    this.playing = true;
    this.media.playbackRate = this.plan.rate;
    this.media.currentTime = this.plan.fromSec;
    this.media.play().catch((error: unknown) => {
      // Lệnh phát bị lệnh sau thay thế cũng báo lỗi, nhưng đó không phải là bị chặn.
      const replaced = error instanceof DOMException && error.name === 'AbortError';
      if (replaced || !this.active) return;
      this.end('blocked');
      this.restorePlace();
    });
    this.watch();
  }

  private watch(): void {
    if (!this.plan) return;
    if (!this.media.isConnected) {
      this.end('viewer');
      return;
    }
    const leftMs = ((this.plan.toSec - this.media.currentTime) / this.plan.rate) * 1_000;
    if (this.media.ended || leftMs <= CLOSE_ENOUGH_MS) this.stop();
    else this.timer = setTimeout(() => this.watch(), Math.min(leftMs, CHECK_MS));
  }

  /** Chỉ phản ứng khi trạng thái video khác với điều TinySub vừa làm. */
  private readonly handleMediaEvent = (event: Event): void => {
    const { media, playing, before } = this;
    const { fromSec, toSec } = this.plan ?? { fromSec: before.time, toSec: before.time };
    const moved =
      media.currentTime < fromSec - SEEK_SLACK_SEC || media.currentTime > toSec + SEEK_SLACK_SEC;
    const byViewer =
      event.type === 'emptied' ||
      (event.type === 'seeking' && moved) ||
      (event.type === 'play' && !playing && !media.paused) ||
      (event.type === 'pause' && playing && media.paused && !media.ended);
    if (byViewer) this.end('viewer');
  };

  /** Người xem đã tự điều khiển thì để video ở nguyên chỗ họ chọn, chỉ trả lại tốc độ. */
  private end(reason: 'viewer' | 'blocked'): void {
    if (!this.active) return;
    this.release();
    this.report({ type: 'ended', reason });
  }

  private release(): void {
    this.active = false;
    this.clearTimer();
    for (const type of WATCHED_EVENTS) this.media.removeEventListener(type, this.handleMediaEvent);
    this.media.playbackRate = this.before.rate;
  }

  private clearTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }
}
