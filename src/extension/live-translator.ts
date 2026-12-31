import type {
  TinyAsrLanguageCode,
  TranslationState,
  TranslationTargetLanguage,
} from '../domain/tinyasr.types';
import { OnDeviceTranslatorService } from '../engine/translator.service';

const LIVE_TRANSLATE_INTERVAL_MS = 350;

export class LiveSubtitleTranslator {
  private readonly service = new OnDeviceTranslatorService();
  private state: TranslationState = 'off';
  private lastSource = '';
  private lastTranslated = '';
  private lastRequestAt = 0;
  private liveSeq = 0;

  getState(): TranslationState {
    return this.state;
  }

  getLatestTranslation(): string {
    return this.state === 'ready' ? this.lastTranslated : '';
  }

  async configure(
    source: TinyAsrLanguageCode | null,
    target: TranslationTargetLanguage,
  ): Promise<TranslationState> {
    this.lastSource = '';
    this.lastTranslated = '';
    this.liveSeq++;
    this.state = await this.service.configure(source, target);
    return this.state;
  }

  async translateCommitted(text: string): Promise<string> {
    if (this.state !== 'ready') return '';
    return this.service.translate(text);
  }

  requestLive(text: string, onTranslated: (translatedLine: string) => void): void {
    if (this.state !== 'ready') return;
    const clean = text.trim();
    if (!clean || clean === this.lastSource) return;

    const now = Date.now();
    if (now - this.lastRequestAt < LIVE_TRANSLATE_INTERVAL_MS) return;
    this.lastRequestAt = now;
    this.lastSource = clean;
    const seq = ++this.liveSeq;

    void this.service.translate(clean).then((result) => {
      if (seq !== this.liveSeq || !result) return;
      this.lastTranslated = result;
      onTranslated(result);
    });
  }

  dispose(): void {
    this.liveSeq++;
    this.lastSource = '';
    this.lastTranslated = '';
    this.state = 'off';
    this.service.dispose();
  }
}
