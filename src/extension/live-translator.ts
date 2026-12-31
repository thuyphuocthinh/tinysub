import { LiveClauseTracker, type SentenceDraft } from '../domain/live-clause-tracker';
import type {
  TinyAsrLanguageCode,
  TranslationEngine,
  TranslationMode,
  TranslationState,
  TranslationTargetLanguage,
} from '../domain/tinyasr.types';
import type { LiveTranscriptState } from '../domain/transcript.store';
import { OnDeviceTranslatorService } from '../engine/translator.service';

const HAS_CONTENT_REGEX = /[\p{L}\p{N}]/u;
const IDLE_FLUSH_MS = 1_200;
const MAX_QUEUED_SENTENCES = 2;

type TranslatedLineHandler = (translatedLine: string) => void;

interface TranslationTask {
  readonly draft: SentenceDraft;
  readonly onTranslated: TranslatedLineHandler;
}

export class LiveSubtitleTranslator {
  private readonly service = new OnDeviceTranslatorService();
  private readonly clauseTracker = new LiveClauseTracker();
  private queue: readonly TranslationTask[] = [];
  private currentLine = '';
  private configuredPair = '';
  private configuredMode: TranslationMode | null = null;
  private lastSourceKey = '';
  private idleTimer: number | null = null;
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
    const otherSentences = this.queue.filter((queued) => queued.draft.id !== task.draft.id);
    this.queue = [...otherSentences, task].slice(-MAX_QUEUED_SENTENCES);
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
    this.idleTimer = window.setTimeout(() => {
      this.idleTimer = null;
      for (const draft of this.clauseTracker.consume(transcript, true)) {
        this.submit({ draft, onTranslated });
      }
    }, IDLE_FLUSH_MS);
  }

  private clearIdleTimer(): void {
    if (this.idleTimer === null) return;
    window.clearTimeout(this.idleTimer);
    this.idleTimer = null;
  }

  private resetRunState(): void {
    this.clearIdleTimer();
    this.generation++;
    this.queue = [];
    this.currentLine = '';
    this.lastSourceKey = '';
    this.clauseTracker.reset();
    this.inFlight = false;
  }

  private showLine(line: string, onTranslated: TranslatedLineHandler): void {
    if (!HAS_CONTENT_REGEX.test(line) || line === this.currentLine) return;
    this.currentLine = line;
    onTranslated(line);
  }

  private runTask(task: TranslationTask): void {
    this.inFlight = true;
    const currentGen = this.generation;
    void this.service
      .translate(task.draft.text)
      .then((result) => {
        if (currentGen === this.generation) this.showLine(result.trim(), task.onTranslated);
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
