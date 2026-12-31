import { extractCommittedChunk } from '../domain/cue-builder';
import {
  getLanguagePack,
  type RuntimeMessage,
  type SubtitleSessionStatus,
  type TinyAsrInputLanguage,
  type TinyAsrLanguageCode,
  type TinyAsrStreamEvent,
  type TranslationState,
  type TranslationTargetLanguage,
} from '../domain/tinyasr.types';
import {
  applyStreamEvents,
  buildSubtitleDisplay,
  EMPTY_LIVE_TRANSCRIPT,
  type LiveTranscriptState,
} from '../domain/transcript.store';
import { buildOverlayTranslationSource, LID_CANDIDATES_CSV } from '../domain/translation-policy';
import { LiveSubtitleTranslator } from './live-translator';
import { openTabAudioCapture, type ActiveTabAudioCapture } from './offscreen-audio';
import { OffscreenWorkerClient } from './offscreen-worker';

class OffscreenSubtitleRunner {
  private readonly workerClient: OffscreenWorkerClient;
  private readonly translator = new LiveSubtitleTranslator();
  private capture: ActiveTabAudioCapture | null = null;
  private abortController: AbortController | null = null;
  private transcript: LiveTranscriptState = EMPTY_LIVE_TRANSCRIPT;
  private activeTabId: number | null = null;
  private concreteLang: TinyAsrLanguageCode | null = null;
  private translateTo: TranslationTargetLanguage = 'off';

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

  async start(
    tabId: number,
    streamId: string,
    lang: TinyAsrInputLanguage,
    translateTo: TranslationTargetLanguage,
  ): Promise<void> {
    this.stop();
    const controller = new AbortController();
    this.abortController = controller;
    this.activeTabId = tabId;
    this.translateTo = translateTo;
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

  async setTranslationTarget(translateTo: TranslationTargetLanguage): Promise<void> {
    this.translateTo = translateTo;
    if (this.activeTabId === null) return;
    const state = await this.translator.configure(this.concreteLang, translateTo);
    const status: SubtitleSessionStatus = this.concreteLang ? 'listening' : 'loading';
    this.notifyStatus(this.activeTabId, status, this.concreteLang, state);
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
  }

  private async startFixedLanguageMode(
    tabId: number,
    streamId: string,
    lang: TinyAsrLanguageCode,
    signal: AbortSignal,
  ): Promise<void> {
    const pack = getLanguagePack(lang);
    const [, translationState] = await Promise.all([
      this.workerClient.ensureModel(lang, signal),
      this.translator.configure(lang, this.translateTo),
    ]);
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
    this.notifyStatus(tabId, 'listening', lang, translationState);
  }

  private async handleDetectedLanguage(lang: TinyAsrLanguageCode): Promise<void> {
    const tabId = this.activeTabId;
    const capture = this.capture;
    const signal = this.abortController?.signal;
    if (tabId === null || !capture || !signal || signal.aborted) return;

    this.concreteLang = lang;
    try {
      const pack = getLanguagePack(lang);
      const [, translationState] = await Promise.all([
        this.workerClient.ensureModel(lang, signal),
        this.translator.configure(lang, this.translateTo),
      ]);
      if (signal.aborted) return;

      this.workerClient.post({
        type: 'start',
        file: pack.file,
        lang: pack.code,
        inputSampleRate: capture.sampleRate,
        replayBuffered: true,
      });
      this.notifyStatus(tabId, 'listening', lang, translationState);
    } catch (error: unknown) {
      if (signal.aborted) return;
      this.cleanupCaptureOnly();
      const message =
        error instanceof Error ? error.message : 'Không thể tải gói ngôn ngữ đã nhận diện.';
      this.notifyStatus(tabId, 'error', lang, this.translator.getState(), message);
    }
  }

  private handleAsrEvents(tabId: number, events: readonly TinyAsrStreamEvent[]): void {
    this.transcript = applyStreamEvents(this.transcript, events);
    const display = buildSubtitleDisplay(this.transcript);
    const committedChunk = extractCommittedChunk(events);
    const overlaySource = buildOverlayTranslationSource(display.committedLine, display.liveLine);

    this.translator.requestLive(overlaySource, (translatedLine) => {
      if (this.activeTabId !== tabId) return;
      this.sendRuntime({
        target: 'background',
        type: 'OFFSCREEN_SUBTITLE',
        tabId,
        payload: { ...buildSubtitleDisplay(this.transcript), translatedLine },
      });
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
      errorMessage: errorMessage ?? null,
    });
  }
}

const runner = new OffscreenSubtitleRunner();

chrome.runtime.onMessage.addListener((message: RuntimeMessage, _sender, sendResponse) => {
  if (!message || message.target !== 'offscreen') return false;
  if (message.type === 'OFFSCREEN_START') {
    void runner.start(message.tabId, message.streamId, message.lang, message.translateTo);
    sendResponse({ ok: true });
    return false;
  }
  if (message.type === 'OFFSCREEN_SET_TRANSLATION') {
    void runner.setTranslationTarget(message.translateTo);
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
