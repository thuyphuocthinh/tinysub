/** Một bản thu giọng người học: thu, dừng, nghe lại. Chỉ giữ bản gần nhất, trong bộ nhớ. */
import type { VoiceClip } from '../../domain/voice-clip';
import { explainMicProblem, VoiceRecorder, type MicProblem } from '../../engine/voice-recorder';

/** Quên bấm dừng thì micro không chạy mãi. */
const MAX_TAKE_MS = 30_000;

export type VoiceStatus = 'off' | 'opening' | 'recording' | 'playing';
/** `ready`: vừa có quyền micro; `silent`: thu xong mà không nghe thấy giọng. */
export type VoiceNotice = MicProblem | 'ready' | 'silent';

export interface VoiceSnapshot {
  readonly status: VoiceStatus;
  readonly hasClip: boolean;
  readonly notice: VoiceNotice | null;
}

export const NO_VOICE: VoiceSnapshot = { status: 'off', hasClip: false, notice: null };

export class VoiceTake {
  private readonly recorder = new VoiceRecorder();
  private clip: VoiceClip | null = null;
  private status: VoiceStatus = 'off';
  private limit: number | null = null;
  /** Đổi mỗi khi người học bấm việc khác: việc còn dở từ trước phải tự bỏ. */
  private step = 0;

  constructor(private readonly onChange: (snapshot: VoiceSnapshot) => void) {}

  async record(): Promise<void> {
    this.reset();
    const { step } = this;
    this.show('opening');
    try {
      await this.recorder.record();
    } catch (error: unknown) {
      console.warn('[TinySub sidepanel] Microphone unavailable:', error);
      const problem = await explainMicProblem(error);
      if (step !== this.step) return;
      this.reset();
      this.show('off', problem);
      return;
    }
    if (step !== this.step) return;
    this.show('recording');
    this.limit = window.setTimeout(() => this.finish(), MAX_TAKE_MS);
  }

  finish(): void {
    if (this.status === 'opening') {
      this.reset();
      return;
    }
    if (this.status !== 'recording') return;
    const clip = this.recorder.finish();
    this.reset();
    this.clip = clip;
    this.show('off', clip ? null : 'silent');
  }

  play(): void {
    if (!this.clip || this.status !== 'off') return;
    const { step } = this;
    this.show('playing');
    void this.recorder.play(this.clip).then(() => {
      if (step === this.step) this.show('off');
    });
  }

  hush(): void {
    if (this.status !== 'playing') return;
    this.step += 1;
    this.recorder.stopPlaying();
    this.show('off');
  }

  /** Sang câu khác, thu lại hoặc thoát: tắt micro và bỏ bản thu cũ. */
  reset(): void {
    this.step += 1;
    if (this.limit !== null) window.clearTimeout(this.limit);
    this.limit = null;
    this.recorder.closeMic();
    this.recorder.stopPlaying();
    this.clip = null;
    this.show('off');
  }

  dispose(): void {
    this.reset();
    this.recorder.dispose();
  }

  private show(status: VoiceStatus, notice: VoiceNotice | null = null): void {
    this.status = status;
    this.onChange({ status, hasClip: this.clip !== null, notice });
  }
}
