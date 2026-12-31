import { LiveCaption } from './live-caption';
import { OpenWordStabilizer } from './open-word-stabilizer';
import type { SubtitleDisplayPayload, TinyAsrStreamEvent } from './tinyasr.types';
import {
  applyStreamEvents,
  EMPTY_LIVE_TRANSCRIPT,
  type LiveTranscriptState,
} from './transcript.store';

const EMPTY_DISPLAY: SubtitleDisplayPayload = { committedLine: '', liveLine: '' };

/** Sự kiện thô của ASR → lời thoại đã lọc phần đoán chưa chắc (để dịch) và phụ đề đang hiện. */
export class CaptionPipeline {
  private raw: LiveTranscriptState = EMPTY_LIVE_TRANSCRIPT;
  private settled: LiveTranscriptState = EMPTY_LIVE_TRANSCRIPT;
  private shown: SubtitleDisplayPayload = EMPTY_DISPLAY;
  private readonly stabilizer = new OpenWordStabilizer();
  private readonly caption = new LiveCaption();

  get transcript(): LiveTranscriptState {
    return this.settled;
  }

  get display(): SubtitleDisplayPayload {
    return this.shown;
  }

  setLanguage(lang: string): void {
    this.stabilizer.setLanguage(lang);
    this.caption.setLanguage(lang);
  }

  reset(): void {
    this.raw = EMPTY_LIVE_TRANSCRIPT;
    this.settled = EMPTY_LIVE_TRANSCRIPT;
    this.shown = EMPTY_DISPLAY;
    this.stabilizer.reset();
    this.caption.reset();
  }

  push(events: readonly TinyAsrStreamEvent[]): void {
    this.raw = applyStreamEvents(this.raw, events);
    this.settled = this.stabilizer.apply(this.raw);
    this.shown = this.caption.update(this.settled);
  }
}
