import { extractCommittedChunk } from '../domain/cue-builder';
import {
  DEFAULT_SETTINGS,
  getLanguagePack,
  type RuntimeMessage,
  type SubtitleSessionStatus,
  type TinyAsrInputLanguage,
  type TinyAsrLanguageCode,
  type TinyAsrStreamEvent,
  type TranslationMode,
  type TranslationState,
  type TranslationTargetLanguage,
} from '../domain/tinyasr.types';
import {
  applyStreamEvents,
  buildSubtitleDisplay,
  EMPTY_LIVE_TRANSCRIPT,
  type LiveTranscriptState,
} from '../domain/transcript.store';
import { LID_CANDIDATES_CSV } from '../domain/translation-policy';
import { LiveSubtitleTranslator } from './live-translator';
import { openTabAudioCapture, type ActiveTabAudioCapture } from './offscreen-audio';
import { OffscreenWorkerClient } from './offscreen-worker';

interface OffscreenStartOptions {
  readonly tabId: number;
  readonly streamId: string;
  readonly lang: TinyAsrInputLanguage;
  readonly translateTo: TranslationTargetLanguage;
  readonly translationMode: TranslationMode;
}

class OffscreenSubtitleRunner {
  private readonly workerClient: OffscreenWorkerClient;
  private readonly translator = new LiveSubtitleTranslator();
  private capture: ActiveTabAudioCapture | null = null;
  private abortController: AbortController | null = null;
  private transcript: LiveTranscriptState = EMPTY_LIVE_TRANSCRIPT;
  private activeTabId: number | null = null;
  private concreteLang: TinyAsrLanguageCode | null = null;
  private translateTo: TranslationTargetLanguage = 'off';
  private translationMode: TranslationMode = DEFAULT_SETTINGS.translationMode;

  constructor() {
    this.workerClient = new OffscreenWorkerClient({
      onDetectedLang: (lang) => {
        void this.handleDetectedLanguage(lang);
      },
      onAsrEvents: (events) => {
        if (this.activeTabId !== null) this.handleAsrEvents(this.activeTabId, events);
      },
      onFatalError: () => {
        if (this.activeTabId !== null) {
          const tabId = this.activeTabId;
          this.stop();
          this.notifyStatus(tabId, 'error', null, 'off', 'Không thể xử lý âm thanh lúc này.');
        }
      },
    });
  }

  async start(options: OffscreenStartOptions): Promise<void> {
    const { tabId, streamId, lang, translateTo, translationMode } = options;
    this.stop();
    const controller = new AbortController();
    this.abortController = controller;
    this.activeTabId = tabId;
    this.translateTo = translateTo;
    this.translationMode = translationMode;
    this.concreteLang = lang === 'auto' ? null : lang;
    this.transcript = EMPTY_LIVE_TRANSCRIPT;
    this.notifyStatus(tabId, 'loading', null, translateTo === 'off' ? 'off' : 'downloading');

    try {
      await this.workerClient.ensureWorker(controller.signal);
      if (lang === 'auto') {
        await this.startAutoDetectMode(tabId, streamId, controller.signal);
        return;
      }
      await this.startFixedLanguageMode(tabId, streamId, lang, controller.signal);
    } catch (error: unknown) {
      if (controller.signal.aborted) return;
      this.cleanupCaptureOnly();
      const message =
        error instanceof Error ? error.message : 'Không thể khởi động nhận diện giọng nói.';
      this.notifyStatus(tabId, 'error', this.concreteLang, this.translator.getState(), message);
    }
  }

  setTranslationConfig(
    translateTo: TranslationTargetLanguage,
    translationMode: TranslationMode,
  ): void {
    // Đổi cỡ chữ hay kiểu hiển thị cũng đi qua đây: không khởi động lại bộ dịch khi cấu hình giữ nguyên.
    if (this.translator.isConfiguredFor(translateTo, translationMode)) return;
    this.translateTo = translateTo;
    this.translationMode = translationMode;
    const tabId = this.activeTabId;
    const signal = this.abortController?.signal;
    if (tabId === null || !signal || signal.aborted) return;

    if (!this.concreteLang) {
      const state: TranslationState = translateTo === 'off' ? 'off' : 'downloading';
      this.notifyStatus(tabId, this.capture ? 'detecting' : 'loading', null, state);
      return;
    }
    if (translateTo === 'off') {
      this.translator.dispose();
      this.notifyStatus(tabId, 'listening', this.concreteLang, 'off');
      return;
    }
    this.notifyStatus(tabId, 'listening', this.concreteLang, 'downloading');
    this.configureTranslatorInBackground(tabId, this.concreteLang, signal);
  }

  async translateText(text: string): Promise<string> {
    return this.translator.translateCommitted(text);
  }

  stop(): void {
    this.abortController?.abort();
    this.abortController = null;
    this.cleanupCaptureOnly();
    this.translator.dispose();
    this.activeTabId = null;
    this.concreteLang = null;
    this.transcript = EMPTY_LIVE_TRANSCRIPT;
    this.workerClient.post({ type: 'stop' });
  }

  private async startAutoDetectMode(
    tabId: number,
    streamId: string,
    signal: AbortSignal,
  ): Promise<void> {
    await this.workerClient.ensureLidModel(signal);
    if (signal.aborted) return;
    const capture = await openTabAudioCapture(tabId, streamId, (samples) => {
      this.workerClient.post({ type: 'audio', samples }, [samples.buffer]);
    });
    if (signal.aborted) {
      capture.close();
      return;
    }
    this.capture = capture;
    this.workerClient.post({
      type: 'detect_start',
      inputSampleRate: capture.sampleRate,
      candidates: LID_CANDIDATES_CSV,
    });
    this.notifyStatus(tabId, 'detecting', null, this.translateTo === 'off' ? 'off' : 'downloading');
  }

  private async startFixedLanguageMode(
    tabId: number,
    streamId: string,
    lang: TinyAsrLanguageCode,
    signal: AbortSignal,
  ): Promise<void> {
    const pack = getLanguagePack(lang);
    await this.workerClient.ensureModel(lang, signal);
    if (signal.aborted) return;

    const capture = await openTabAudioCapture(tabId, streamId, (samples) => {
      this.workerClient.post({ type: 'audio', samples }, [samples.buffer]);
    });
    if (signal.aborted) {
      capture.close();
      return;
    }
    this.capture = capture;
    this.workerClient.post({
      type: 'start',
      file: pack.file,
      lang: pack.code,
      inputSampleRate: capture.sampleRate,
    });
    const initialTranslationState: TranslationState =
      this.translateTo === 'off' ? 'off' : 'downloading';
    this.notifyStatus(tabId, 'listening', lang, initialTranslationState);
    this.configureTranslatorInBackground(tabId, lang, signal);
  }

  private async handleDetectedLanguage(lang: TinyAsrLanguageCode): Promise<void> {
    const tabId = this.activeTabId;
    const capture = this.capture;
    const signal = this.abortController?.signal;
    if (tabId === null || !capture || !signal || signal.aborted) return;

    this.concreteLang = lang;
    const waitingState: TranslationState = this.translateTo === 'off' ? 'off' : 'downloading';
    this.notifyStatus(tabId, 'loading', lang, waitingState);
    try {
      const pack = getLanguagePack(lang);
      await this.workerClient.ensureModel(lang, signal);
      if (signal.aborted) return;

      this.workerClient.post({
        type: 'start',
        file: pack.file,
        lang: pack.code,
        inputSampleRate: capture.sampleRate,
        replayBuffered: true,
      });
      const initialTranslationState: TranslationState =
        this.translateTo === 'off' ? 'off' : 'downloading';
      this.notifyStatus(tabId, 'listening', lang, initialTranslationState);
      this.configureTranslatorInBackground(tabId, lang, signal);
    } catch (error: unknown) {
      if (signal.aborted) return;
      this.cleanupCaptureOnly();
      const message =
        error instanceof Error ? error.message : 'Không thể tải gói ngôn ngữ đã nhận diện.';
      this.notifyStatus(tabId, 'error', lang, this.translator.getState(), message);
    }
  }

  private configureTranslatorInBackground(
    tabId: number,
    lang: TinyAsrLanguageCode,
    signal: AbortSignal,
  ): void {
    const target = this.translateTo;
    const mode = this.translationMode;
    if (target === 'off') {
      this.translator.dispose();
      return;
    }

    void this.translator
      .configure(lang, target, mode)
      .then((state) => {
        if (signal.aborted || this.activeTabId !== tabId) return;
        if (this.translateTo !== target || this.translationMode !== mode) return;
        this.notifyStatus(tabId, 'listening', lang, state);
        if (state === 'ready') {
          this.translator.syncToTranscript(this.transcript, (line) => {
            this.pushTranslatedOverlay(tabId, line);
          });
        }
      })
      .catch((error: unknown) => {
        console.warn('TinySub background translator warmup skipped:', error);
      });
  }

  private pushTranslatedOverlay(tabId: number, translatedLine: string): void {
    if (this.activeTabId !== tabId) return;
    this.sendRuntime({
      target: 'background',
      type: 'OFFSCREEN_SUBTITLE',
      tabId,
      payload: { ...buildSubtitleDisplay(this.transcript), translatedLine },
    });
  }

  private handleAsrEvents(tabId: number, events: readonly TinyAsrStreamEvent[]): void {
    this.transcript = applyStreamEvents(this.transcript, events);
    const display = buildSubtitleDisplay(this.transcript);
    const committedChunk = extractCommittedChunk(events);

    this.translator.processTranscript(this.transcript, (line) => {
      this.pushTranslatedOverlay(tabId, line);
    });
    this.sendRuntime({
      target: 'background',
      type: 'OFFSCREEN_SUBTITLE',
      tabId,
      payload: { ...display, translatedLine: this.translator.getLatestTranslation() },
      committedChunk,
    });
  }

  private cleanupCaptureOnly(): void {
    this.capture?.close();
    this.capture = null;
  }

  private sendRuntime(msg: RuntimeMessage): void {
    void chrome.runtime.sendMessage(msg).catch((error: unknown) => {
      console.warn('TinySub message relay warning:', error);
    });
  }

  private notifyStatus(
    tabId: number,
    status: SubtitleSessionStatus,
    detectedLang: TinyAsrLanguageCode | null,
    translationState: TranslationState,
    errorMessage?: string,
  ): void {
    this.sendRuntime({
      target: 'background',
      type: 'OFFSCREEN_STATUS',
      tabId,
      status,
      detectedLang,
      translationState,
      translationEngine: this.translator.getEngine(),
      errorMessage: errorMessage ?? null,
    });
  }
}

const runner = new OffscreenSubtitleRunner();

chrome.runtime.onMessage.addListener((message: RuntimeMessage, _sender, sendResponse) => {
  if (!message || message.target !== 'offscreen') return false;
  if (message.type === 'OFFSCREEN_START') {
    void runner.start({
      tabId: message.tabId,
      streamId: message.streamId,
      lang: message.lang,
      translateTo: message.translateTo,
      translationMode: message.translationMode,
    });
    sendResponse({ ok: true });
    return false;
  }
  if (message.type === 'OFFSCREEN_SET_TRANSLATION') {
    runner.setTranslationConfig(message.translateTo, message.translationMode);
    sendResponse({ ok: true });
    return false;
  }
  if (message.type === 'OFFSCREEN_TRANSLATE_TEXT') {
    void runner.translateText(message.text).then((translated) => {
      sendResponse({ translated });
    });
    return true;
  }
  if (message.type === 'OFFSCREEN_STOP') {
    runner.stop();
    sendResponse({ ok: true });
    return false;
  }
  return false;
});
