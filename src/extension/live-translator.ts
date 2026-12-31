import type {
  TinyAsrLanguageCode,
  TranslationEngine,
  TranslationMode,
  TranslationState,
  TranslationTargetLanguage,
} from '../domain/tinyasr.types';
import { OnDeviceTranslatorService } from '../engine/translator.service';

export class LiveSubtitleTranslator {
  private readonly service = new OnDeviceTranslatorService();
  private state: TranslationState = 'off';
  private lastSubmitted = '';
  private lastTranslated = '';
  private inFlight = false;
  private queuedText = '';
  private generation = 0;

  getState(): TranslationState {
    return this.state;
  }

  getEngine(): TranslationEngine {
    return this.service.getActiveEngine();
  }

  getLatestTranslation(): string {
    return this.state === 'ready' ? this.lastTranslated : '';
  }

  async configure(
    source: TinyAsrLanguageCode | null,
    target: TranslationTargetLanguage,
    mode: TranslationMode = 'ai',
  ): Promise<TranslationState> {
    this.resetRunState();
    const currentGen = this.generation;
    this.state = !source || target === 'off' ? 'off' : 'downloading';

    const nextState = await this.service.configure(source, target, mode);
    if (currentGen !== this.generation) return this.state;
    this.state = nextState;
    return this.state;
  }

  async translateCommitted(text: string): Promise<string> {
    if (this.state !== 'ready') return '';
    return this.service.translate(text);
  }

  requestLive(text: string, onTranslated: (translatedLine: string) => void): void {
    if (this.state !== 'ready') return;
    const clean = text.trim();
    if (!clean || clean === this.lastSubmitted) return;

    if (this.inFlight) {
      this.queuedText = clean;
      return;
    }
    this.runSingleFlight(clean, onTranslated);
  }

  dispose(): void {
    this.resetRunState();
    this.state = 'off';
    this.service.dispose();
  }

  private resetRunState(): void {
    this.generation++;
    this.lastSubmitted = '';
    this.lastTranslated = '';
    this.inFlight = false;
    this.queuedText = '';
  }

  private runSingleFlight(
    sourceText: string,
    onTranslated: (translatedLine: string) => void,
  ): void {
    this.inFlight = true;
    this.lastSubmitted = sourceText;
    const currentGen = this.generation;

    void this.service
      .translate(sourceText)
      .then((result) => {
        if (currentGen !== this.generation) return;
        if (result) {
          this.lastTranslated = result;
          onTranslated(result);
        }
      })
      .catch((error: unknown) => {
        console.warn('TinySub live translate warning:', error);
      })
      .finally(() => {
        if (currentGen !== this.generation) return;
        this.inFlight = false;
        const pending = this.queuedText;
        this.queuedText = '';
        if (pending && pending !== this.lastSubmitted) {
          this.runSingleFlight(pending, onTranslated);
        }
      });
  }
}
