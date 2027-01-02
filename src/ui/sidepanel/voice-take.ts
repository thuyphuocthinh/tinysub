/** Một bản thu giọng người học: thu, dừng, nghe lại. Chỉ giữ bản gần nhất, trong bộ nhớ. */
import type { VoiceClip } from '../../domain/voice-clip';
import { explainMicProblem, VoiceRecorder, type MicProblem } from '../../engine/voice-recorder';

/** Quên bấm dừng thì micro không chạy mãi. */
const MAX_TAKE_MS = 30_000;

export type VoiceStatus = 'off' | 'opening' | 'recording' | 'playing';
/** `ready`: vừa có quyền micro; `silent`: thu xong mà không nghe thấy giọng. */
export type VoiceNotice = MicProblem | 'ready' | 'silent';

/** Chữ máy nghe được từ bản thu. Chỉ để tham khảo: máy hay nghe nhầm giọng người học. */
export interface HeardText {
  readonly state: 'none' | 'listening' | 'done' | 'failed';
  readonly text: string;
}

const NOT_HEARD: HeardText = { state: 'none', text: '' };

export interface VoiceSnapshot {
  readonly status: VoiceStatus;
  readonly hasClip: boolean;
  readonly notice: VoiceNotice | null;
  readonly heard: HeardText;
}

export const NO_VOICE: VoiceSnapshot = { status: 'off', hasClip: false, notice: null, heard: NOT_HEARD };

export class VoiceTake {
  private readonly recorder = new VoiceRecorder();
  private clip: VoiceClip | null = null;
  private heard = NOT_HEARD;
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

  async readBack(recognize: (clip: VoiceClip) => Promise<string>): Promise<void> {
    const { clip } = this;
    if (!clip || this.heard.state === 'listening') return;
    this.setHeard({ state: 'listening', text: '' });
    try {
      const text = await recognize(clip);
      if (this.clip === clip) this.setHeard({ state: 'done', text });
    } catch (error: unknown) {
      if (this.clip !== clip) return;
      console.warn('[TinySub sidepanel] Reading the take back failed:', error);
      this.setHeard({ state: 'failed', text: '' });
    }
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
    this.heard = NOT_HEARD;
    this.show('off');
  }

  dispose(): void {
    this.reset();
    this.recorder.dispose();
  }

  private setHeard(heard: HeardText): void {
    this.heard = heard;
    this.show(this.status);
  }

  private show(status: VoiceStatus, notice: VoiceNotice | null = null): void {
    this.status = status;
    this.onChange({ status, hasClip: this.clip !== null, notice, heard: this.heard });
  }
}
