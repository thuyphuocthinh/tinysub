import { LiveClauseTracker, type SentenceDraft } from '../domain/live-clause-tracker';
import type {
  TinyAsrLanguageCode,
  TranslationEngine,
  TranslationMode,
  TranslationState,
  TranslationTargetLanguage,
} from '../domain/tinyasr.types';
import type { LiveTranscriptState } from '../domain/transcript.store';
import { TranslationPacer } from '../domain/translation-pacer';
import { OnDeviceTranslatorService } from '../engine/translator.service';

const IDLE_FLUSH_MS = 1_200;
/** ASR hay trả chữ theo từng đợt, nên chờ thêm rồi mới coi là người nói đã ngừng hẳn. */
const PAUSE_CONFIRM_MS = 1_000;
const MAX_QUEUED_SENTENCES = 2;

type TranslatedLineHandler = (translatedLine: string) => void;

interface TranslationTask {
  readonly draft: SentenceDraft;
  readonly onTranslated: TranslatedLineHandler;
}

export class LiveSubtitleTranslator {
  private readonly service = new OnDeviceTranslatorService();
  private readonly clauseTracker = new LiveClauseTracker();
  private readonly pacer = new TranslationPacer();
  private queue: readonly TranslationTask[] = [];
  private currentLine = '';
  private configuredPair = '';
  private configuredMode: TranslationMode | null = null;
  private lastSourceKey = '';
  private idleTimer: number | null = null;
  private holdTimer: number | null = null;
  /** Người nói đã ngừng: bản dịch về lúc này là đủ câu, hiện hết. */
  private speakerPaused = false;
  private state: TranslationState = 'off';
  private inFlight = false;
  private generation = 0;

  getState(): TranslationState {
    return this.state;
  }

  getEngine(): TranslationEngine {
    return this.service.getActiveEngine();
  }

  getLatestTranslation(): string {
    return this.currentLine;
  }

  getLatestSource(): string {
    return this.pacer.shownSource;
  }

  isConfiguredFor(target: TranslationTargetLanguage, mode: TranslationMode): boolean {
    const active = this.state === 'ready' || this.state === 'downloading';
    return active && this.configuredPair.endsWith(`->${target}`) && this.configuredMode === mode;
  }

  async configure(
    source: TinyAsrLanguageCode | null,
    target: TranslationTargetLanguage,
    mode: TranslationMode = 'ai',
  ): Promise<TranslationState> {
    const pair = `${source ?? ''}->${target}`;
    // Chỉ đổi Nhanh/AI: giữ dòng dịch đang hiện cho tới khi bộ dịch mới có kết quả.
    const keptLine = pair === this.configuredPair ? this.currentLine : '';
    this.resetRunState();
    this.currentLine = keptLine;
    this.configuredPair = pair;
    this.configuredMode = mode;
    const currentGen = this.generation;
    if (source) this.clauseTracker.setLanguage(source);
    this.state = !source || target === 'off' ? 'off' : 'downloading';

    const nextState = await this.service.configure(source, target, mode);
    if (currentGen !== this.generation) return this.state;
    this.state = nextState;
    if (nextState !== 'ready') this.currentLine = '';
    return this.state;
  }

  async translateCommitted(text: string): Promise<string> {
    if (this.state !== 'ready') return '';
    return this.service.translateForHistory(text);
  }

  syncToTranscript(transcript: LiveTranscriptState, onTranslated: TranslatedLineHandler): void {
    if (this.state !== 'ready') return;
    const initial = this.clauseTracker.syncToLatest(transcript);
    if (initial) this.submit({ draft: initial, onTranslated });
    this.scheduleIdleFlush(transcript, onTranslated);
  }

  processTranscript(transcript: LiveTranscriptState, onTranslated: TranslatedLineHandler): void {
    if (this.state !== 'ready') return;
    for (const draft of this.clauseTracker.consume(transcript)) {
      this.submit({ draft, onTranslated });
    }
    this.scheduleIdleFlush(transcript, onTranslated);
  }

  dispose(): void {
    this.resetRunState();
    this.configuredPair = '';
    this.configuredMode = null;
    this.state = 'off';
    this.service.dispose();
  }

  /** Bản nháp mới của cùng một câu thay bản đang chờ; câu khác thì xếp hàng để không mất câu đã nói xong. */
  private submit(task: TranslationTask): void {
    if (!this.inFlight) {
      this.runTask(task);
      return;
    }
    const isQueued = this.queue.some((queued) => queued.draft.id === task.draft.id);
    const next = isQueued
      ? this.queue.map((queued) => (queued.draft.id === task.draft.id ? task : queued))
      : [...this.queue, task];
    this.queue = next.slice(-MAX_QUEUED_SENTENCES);
  }

  /** Chỉ đếm lại khi có chữ mới, vì ASR vẫn có thể gửi sự kiện trùng nội dung trong lúc im lặng. */
  private scheduleIdleFlush(
    transcript: LiveTranscriptState,
    onTranslated: TranslatedLineHandler,
  ): void {
    const wordCount = transcript.committed.length + transcript.open.length;
    const lastWord = transcript.open.at(-1) ?? transcript.committed.at(-1);
    const sourceKey = `${wordCount}:${lastWord?.text ?? ''}`;
    if (sourceKey === this.lastSourceKey) return;
    this.lastSourceKey = sourceKey;

    this.clearIdleTimer();
    this.speakerPaused = false;
    this.idleTimer = window.setTimeout(() => {
      this.idleTimer = window.setTimeout(() => this.confirmPause(onTranslated), PAUSE_CONFIRM_MS);
      for (const draft of this.clauseTracker.consume(transcript, true)) {
        this.submit({ draft, onTranslated });
      }
    }, IDLE_FLUSH_MS);
  }

  private confirmPause(onTranslated: TranslatedLineHandler): void {
    this.idleTimer = null;
    this.speakerPaused = true;
    this.pacer.settle();
    this.presentLine(onTranslated);
  }

  private clearIdleTimer(): void {
    if (this.idleTimer === null) return;
    window.clearTimeout(this.idleTimer);
    this.idleTimer = null;
  }

  private clearHoldTimer(): void {
    if (this.holdTimer === null) return;
    window.clearTimeout(this.holdTimer);
    this.holdTimer = null;
  }

  private resetRunState(): void {
    this.clearIdleTimer();
    this.clearHoldTimer();
    this.speakerPaused = false;
    this.pacer.reset();
    this.generation++;
    this.queue = [];
    this.currentLine = '';
    this.lastSourceKey = '';
    this.clauseTracker.reset();
    this.inFlight = false;
  }

  /** Hiện dòng tới lượt; câu sau chờ tới khi người xem kịp đọc câu đang hiện. */
  private presentLine(onTranslated: TranslatedLineHandler): void {
    this.clearHoldTimer();
    const { line, waitMs } = this.pacer.advance(performance.now());
    if (waitMs !== null) {
      this.holdTimer = window.setTimeout(() => this.presentLine(onTranslated), waitMs);
    }
    if (line === null || line === this.currentLine) return;
    this.currentLine = line;
    onTranslated(line);
  }

  private offerTranslation({ draft, onTranslated }: TranslationTask, line: string): void {
    const settled = draft.complete || this.speakerPaused;
    this.pacer.offer({ id: draft.id, source: draft.text, line, settled });
    this.presentLine(onTranslated);
  }

  private runTask(task: TranslationTask): void {
    this.inFlight = true;
    const currentGen = this.generation;
    void this.service
      .translate(task.draft.text)
      .then((result) => {
        if (currentGen === this.generation) this.offerTranslation(task, result.trim());
      })
      .catch((error: unknown) => {
        console.warn('TinySub live translate warning:', error);
      })
      .finally(() => {
        if (currentGen !== this.generation) return;
        const [next, ...rest] = this.queue;
        this.queue = rest;
        if (next) this.runTask(next);
        else this.inFlight = false;
      });
  }
}
