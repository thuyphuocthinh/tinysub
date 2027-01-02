import { CaptionPipeline } from '../domain/caption-pipeline';
import { extractCommittedChunks } from '../domain/cue-builder';
import { scaleDownload, type DownloadListener } from '../domain/download-progress';
import { SessionError, toSessionErrorCode, type SessionErrorCode } from '../domain/session-error';
import {
  DEFAULT_SETTINGS,
  getLanguagePack,
  type DownloadProgress,
  type RuntimeMessage,
  type SubtitleSessionStatus,
  type TinyAsrInputLanguage,
  type TinyAsrLanguageCode,
  type TinyAsrStreamEvent,
  type TranslationMode,
  type TranslationState,
  type TranslationTargetLanguage,
} from '../domain/tinyasr.types';
import { LID_CANDIDATES_CSV } from '../domain/translation-policy';
import { LiveSubtitleTranslator } from './live-translator';
import { openTabAudioCapture, type ActiveTabAudioCapture } from './offscreen-audio';
import { OffscreenWorkerClient } from './offscreen-worker';
import { PracticeMute } from './practice-mute';

/** Chrome cho background ngủ sau 30 giây không có tin nhắn, ví dụ khi video đang im lặng. */
const KEEP_ALIVE_MS = 20_000;
/** Bộ nhận diện chung nhẹ hơn nhiều so với gói ngôn ngữ nên chỉ chiếm đoạn đầu của thanh tải. */
const RUNTIME_SHARE = 0.2;
const MIN_DOWNLOAD_STEP = 0.02;
/** Gói dịch có thể được tải từ Popup hoặc Side Panel, nên tự xem lại thay vì chờ báo. */
const PACK_RECHECK_MS = 3_000;

type RunPhase = Extract<SubtitleSessionStatus, 'loading' | 'detecting' | 'listening'>;

export interface OffscreenStartOptions {
  readonly tabId: number;
  readonly streamId: string;
  readonly lang: TinyAsrInputLanguage;
  readonly translateTo: TranslationTargetLanguage;
  readonly translationMode: TranslationMode;
}

export class OffscreenSubtitleRunner {
  private readonly translator = new LiveSubtitleTranslator();
  private readonly workerClient = new OffscreenWorkerClient({
    onDetectedLang: (lang) => void this.handleDetectedLanguage(lang),
    onAsrEvents: (events) => {
      if (this.activeTabId !== null) this.handleAsrEvents(this.activeTabId, events);
    },
    onFatalError: (message) => this.fail(new SessionError('audio_failed', message)),
  });
  private capture: ActiveTabAudioCapture | null = null;
  /** Huỷ khi dừng hẳn; `run` chỉ huỷ lần nhận diện hiện tại khi đổi ngôn ngữ. */
  private session: AbortController | null = null;
  private run: AbortController | null = null;
  private phase: RunPhase = 'loading';
  private download: DownloadProgress | null = null;
  private readonly captions = new CaptionPipeline();
  private readonly practiceMute = new PracticeMute();
  private activeTabId: number | null = null;
  private inputLang: TinyAsrInputLanguage = DEFAULT_SETTINGS.lang;
  private concreteLang: TinyAsrLanguageCode | null = null;
  private translateTo: TranslationTargetLanguage = 'off';
  private translationMode: TranslationMode = DEFAULT_SETTINGS.translationMode;
  private packTimer: ReturnType<typeof setTimeout> | null = null;
  private keepAliveTimer: ReturnType<typeof setInterval> | null = null;

  async start(options: OffscreenStartOptions): Promise<void> {
    this.stop();
    const session = new AbortController();
    this.session = session;
    this.activeTabId = options.tabId;
    this.inputLang = options.lang;
    this.translateTo = options.translateTo;
    this.translationMode = options.translationMode;
    this.keepAliveTimer = setInterval(
      () => this.sendRuntime({ target: 'background', type: 'GET_STATUS' }),
      KEEP_ALIVE_MS,
    );
    try {
      // streamId hết hạn sau vài giây nên phải mở âm thanh trước khi tải gói ngôn ngữ.
      const capture = await openTabAudioCapture(options.tabId, options.streamId, (samples) => {
        const capturedAt = Date.now();
        const heard = this.practiceMute.pass(samples, capturedAt);
        if (heard) this.workerClient.post({ type: 'audio', samples: heard, capturedAt }, [heard.buffer]);
      });
      if (session.signal.aborted) {
        capture.close();
        return;
      }
      this.capture = capture;
    } catch (error: unknown) {
      if (!session.signal.aborted) this.fail(new SessionError('capture_failed', error));
      return;
    }
    await this.runLanguage(this.inputLang);
  }

  async setLanguage(lang: TinyAsrInputLanguage): Promise<void> {
    if (this.activeTabId === null || lang === this.inputLang) return;
    this.inputLang = lang;
    // Âm thanh đang mở dở: start() sẽ dùng ngôn ngữ mới nhất khi mở xong.
    if (this.capture) await this.runLanguage(lang);
  }

  setTranslationConfig(target: TranslationTargetLanguage, mode: TranslationMode): void {
    // Đổi cỡ chữ hay kiểu hiển thị cũng đi qua đây: không khởi động lại bộ dịch khi cấu hình giữ nguyên.
    const unchanged = target === this.translateTo && mode === this.translationMode;
    const settled = this.phase !== 'listening' || target === 'off';
    if (unchanged && (settled || this.translator.isConfiguredFor(target, mode))) return;
    this.translateTo = target;
    this.translationMode = mode;
    const signal = this.run?.signal;
    if (this.activeTabId === null || !signal || signal.aborted) return;
    this.clearPackTimer();
    if (target === 'off') this.translator.dispose();
    this.enterPhase(this.phase);
    if (this.phase === 'listening' && this.concreteLang) {
      this.configureTranslator(this.concreteLang, signal);
    }
  }

  setPractising(practising: boolean): void {
    this.practiceMute.set(practising, Date.now());
  }

  /** Chốt ngay câu dở của video cũ rồi nghe lại từ đầu, kẻo lời của hai video dính thành một câu. */
  startNewVideo(): void {
    if (this.phase !== 'listening' || !this.concreteLang || !this.capture) return;
    this.postStart(this.concreteLang, this.capture.sampleRate, false);
  }

  async translateText(text: string): Promise<string> {
    return this.translator.translateCommitted(text);
  }

  stop(): void {
    this.session?.abort();
    this.session = null;
    this.run?.abort();
    this.run = null;
    if (this.keepAliveTimer !== null) clearInterval(this.keepAliveTimer);
    this.keepAliveTimer = null;
    this.clearPackTimer();
    this.capture?.close();
    this.capture = null;
    this.translator.dispose();
    this.activeTabId = null;
    this.concreteLang = null;
    this.phase = 'loading';
    this.download = null;
    this.captions.reset();
    this.workerClient.post({ type: 'stop' });
  }

  /** Bắt đầu lại phần nhận diện trên luồng âm thanh đang mở; lần gọi mới huỷ lần đang dở. */
  private async runLanguage(lang: TinyAsrInputLanguage): Promise<void> {
    this.run?.abort();
    const run = new AbortController();
    this.run = run;
    this.workerClient.post({ type: 'stop' });
    this.clearPackTimer();
    this.translator.dispose();
    this.captions.reset();
    this.concreteLang = lang === 'auto' ? null : lang;
    this.download = null;
    this.enterPhase('loading');
    try {
      await this.workerClient.ensureWorker(run.signal, this.trackDownload(run.signal, RUNTIME_SHARE));
      if (lang === 'auto') await this.beginDetecting(run.signal);
      else await this.beginListening(lang, run.signal, false);
    } catch (error: unknown) {
      if (!run.signal.aborted) this.fail(error);
    }
  }

  private async beginDetecting(signal: AbortSignal): Promise<void> {
    await this.workerClient.ensureLidModel(signal, this.trackDownload(signal, 1));
    if (signal.aborted || !this.capture) return;
    this.workerClient.post({
      type: 'detect_start',
      inputSampleRate: this.capture.sampleRate,
      candidates: LID_CANDIDATES_CSV,
    });
    this.enterPhase('detecting');
  }

  private async handleDetectedLanguage(lang: TinyAsrLanguageCode): Promise<void> {
    const signal = this.run?.signal;
    if (!signal || signal.aborted) return;
    this.concreteLang = lang;
    this.enterPhase('loading');
    try {
      await this.beginListening(lang, signal, true);
    } catch (error: unknown) {
      if (!signal.aborted) this.fail(error);
    }
  }

  private async beginListening(
    lang: TinyAsrLanguageCode,
    signal: AbortSignal,
    replayBuffered: boolean,
  ): Promise<void> {
    this.captions.setLanguage(lang);
    await this.workerClient.ensureModel(lang, signal, this.trackDownload(signal, 1));
    if (signal.aborted || !this.capture) return;
    this.postStart(lang, this.capture.sampleRate, replayBuffered);
    this.enterPhase('listening');
    this.configureTranslator(lang, signal);
  }

  private postStart(lang: TinyAsrLanguageCode, inputSampleRate: number, replayBuffered: boolean): void {
    const { file } = getLanguagePack(lang);
    this.workerClient.post({ type: 'start', file, lang, inputSampleRate, replayBuffered });
  }

  private configureTranslator(
    lang: TinyAsrLanguageCode,
    signal: AbortSignal,
    isRecheck = false,
  ): void {
    this.clearPackTimer();
    const target = this.translateTo;
    const mode = this.translationMode;
    if (target === 'off') return;

    void this.translator
      .configure(lang, target, mode)
      .then((state) => {
        if (signal.aborted || this.translateTo !== target || this.translationMode !== mode) return;
        if (state === 'needs_download') {
          this.packTimer = setTimeout(() => this.configureTranslator(lang, signal, true), PACK_RECHECK_MS);
          if (isRecheck) return;
        }
        this.enterPhase('listening', state);
        if (state === 'ready') {
          this.translator.syncToTranscript(this.captions.transcript, (line) => this.pushTranslation(line));
        }
      })
      .catch((error: unknown) => {
        console.warn('TinySub background translator warmup skipped:', error);
      });
  }

  private clearPackTimer(): void {
    if (this.packTimer !== null) clearTimeout(this.packTimer);
    this.packTimer = null;
  }

  private pushTranslation(translatedLine: string): void {
    if (this.activeTabId === null) return;
    this.sendRuntime({
      target: 'background',
      type: 'OFFSCREEN_SUBTITLE',
      tabId: this.activeTabId,
      payload: { ...this.captions.display, translatedLine, translatedFrom: this.translator.getLatestSource() },
    });
  }

  private handleAsrEvents(tabId: number, events: readonly TinyAsrStreamEvent[]): void {
    this.captions.push(events);
    this.translator.processTranscript(this.captions.transcript, (line) => this.pushTranslation(line));
    this.sendRuntime({
      target: 'background',
      type: 'OFFSCREEN_SUBTITLE',
      tabId,
      payload: {
        ...this.captions.display,
        translatedLine: this.translator.getLatestTranslation(),
        translatedFrom: this.translator.getLatestSource(),
      },
      committedChunks: this.practiceMute.trim(
        extractCommittedChunks(events, this.concreteLang ?? 'en', Date.now()),
      ),
    });
  }

  /** Chặng tải sau nối tiếp chỗ thanh đang đứng; chỉ báo khi thanh nhích đủ xa để thấy được. */
  private trackDownload(signal: AbortSignal, to: number): DownloadListener {
    const from = this.download ? (this.download.ratio ?? RUNTIME_SHARE) : 0;
    return scaleDownload(from, to, (ratio) => {
      if (signal.aborted) return;
      const prev = this.download;
      const bothKnown = prev !== null && prev.ratio !== null && ratio !== null;
      const moved = bothKnown
        ? Math.abs(ratio - (prev.ratio ?? 0)) >= MIN_DOWNLOAD_STEP
        : prev === null || prev.ratio !== ratio;
      if (!moved) return;
      this.download = { ratio };
      this.enterPhase('loading');
    });
  }

  private enterPhase(phase: RunPhase, translationState?: TranslationState): void {
    this.phase = phase;
    if (phase !== 'loading') this.download = null;
    const pending: TranslationState = this.translateTo === 'off' ? 'off' : 'downloading';
    this.notifyStatus(phase, translationState ?? pending);
  }

  private fail(error: unknown): void {
    if (this.activeTabId === null) return;
    console.warn('TinySub session failed:', error);
    this.notifyStatus('error', 'off', toSessionErrorCode(error));
    this.stop();
  }

  private notifyStatus(
    status: SubtitleSessionStatus,
    translationState: TranslationState,
    errorCode: SessionErrorCode | null = null,
  ): void {
    if (this.activeTabId === null) return;
    this.sendRuntime({
      target: 'background',
      type: 'OFFSCREEN_STATUS',
      tabId: this.activeTabId,
      status,
      detectedLang: this.concreteLang,
      translationState,
      translationEngine: this.translator.getEngine(),
      errorCode,
      download: this.download,
    });
  }

  private sendRuntime(msg: RuntimeMessage): void {
    void chrome.runtime.sendMessage(msg).catch((error: unknown) => {
      console.warn('TinySub message relay warning:', error);
    });
  }
}
