/** Vòng lặp luyện nói, chạy ngay cạnh video để dừng đúng lúc hết câu. */
import type { PracticeEvent, PracticePhase, PracticePlan } from '../domain/practice';

const CHECK_MS = 100;
/** Dừng một nhịp trước khi nhảy, để câu đang nghe dở không bị ghi nhầm sang mốc của câu luyện. */
const SETTLE_MS = 350;
/** Gần hết câu chừng này thì dừng luôn, chờ thêm sẽ lẹm sang câu sau. */
const CLOSE_ENOUGH_MS = 10;
/** Trình phát có thể tự nhích vị trí một chút; xa hơn mức này mới là người xem tua. */
const SEEK_SLACK_SEC = 1;
const WATCHED_EVENTS = ['play', 'pause', 'seeking', 'emptied'] as const;

export class PracticeLoop {
  private readonly before: { readonly time: number; readonly rate: number; readonly paused: boolean };
  private plan: PracticePlan | null = null;
  private phase: PracticePhase = 'speak';
  private timer: ReturnType<typeof setTimeout> | null = null;
  private active = true;
  private settled: boolean;

  constructor(
    private readonly media: HTMLMediaElement,
    private readonly report: (event: PracticeEvent) => void,
  ) {
    this.before = { time: media.currentTime, rate: media.playbackRate, paused: media.paused };
    this.settled = media.paused;
    for (const type of WATCHED_EVENTS) media.addEventListener(type, this.handleMediaEvent);
  }

  play(plan: PracticePlan): void {
    if (!this.active) return;
    this.plan = plan;
    if (this.settled) {
      this.listen(plan);
      return;
    }
    this.clearTimer();
    this.media.pause();
    this.timer = setTimeout(() => {
      this.settled = true;
      this.listen(plan);
    }, SETTLE_MS);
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

  private listen(plan: PracticePlan): void {
    this.clearTimer();
    this.phase = 'listen';
    this.media.playbackRate = plan.rate;
    this.media.currentTime = plan.fromSec;
    this.report({ type: 'phase', phase: 'listen' });
    this.media.play().catch((error: unknown) => {
      // Lệnh phát bị lệnh sau thay thế cũng báo lỗi, nhưng đó không phải là bị chặn.
      const replaced = error instanceof DOMException && error.name === 'AbortError';
      if (replaced || !this.active) return;
      this.end('blocked');
      this.restorePlace();
    });
    this.watch(plan);
  }

  private watch(plan: PracticePlan): void {
    if (!this.media.isConnected) {
      this.end('viewer');
      return;
    }
    const leftMs = ((plan.toSec - this.media.currentTime) / plan.rate) * 1_000;
    if (this.media.ended || leftMs <= CLOSE_ENOUGH_MS) this.speak(plan);
    else this.timer = setTimeout(() => this.watch(plan), Math.min(leftMs, CHECK_MS));
  }

  private speak(plan: PracticePlan): void {
    this.phase = 'speak';
    this.media.pause();
    this.report({ type: 'phase', phase: 'speak' });
    this.timer = setTimeout(() => this.listen(plan), plan.speakMs);
  }

  /** Chỉ phản ứng khi trạng thái video khác với điều vòng lặp vừa làm. */
  private readonly handleMediaEvent = (event: Event): void => {
    const { media, phase, plan } = this;
    if (!plan) return;
    const moved =
      media.currentTime < plan.fromSec - SEEK_SLACK_SEC ||
      media.currentTime > plan.toSec + SEEK_SLACK_SEC;
    const byViewer =
      event.type === 'emptied' ||
      (event.type === 'seeking' && moved) ||
      (event.type === 'play' && phase === 'speak' && !media.paused) ||
      (event.type === 'pause' && phase === 'listen' && media.paused && !media.ended);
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
