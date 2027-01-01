import {
  getSpeechWindowRule,
  SpeechWindow,
  type SpeechWindowRule,
} from '../domain/speech-window';
import {
  TINYASR_TARGET_SAMPLE_RATE,
  type TinyAsrLanguageCode,
  type TinyAsrStreamEvent,
  type TinyAsrWord,
} from '../domain/tinyasr.types';
import type { TinyAsrWasmBridge } from './tinyasr-wasm.bridge';

const TRAILING_ELLIPSIS_REGEX = /(?:\.\.\.|…)$/;

interface ActiveSpeech {
  readonly file: string;
  readonly lang: TinyAsrLanguageCode;
  readonly rule: SpeechWindowRule | null;
  readonly window: SpeechWindow | null;
}

function shiftWord(word: TinyAsrWord, offsetSec: number): TinyAsrWord {
  if (word.start === undefined || word.end === undefined) return word;
  return {
    ...word,
    start: Math.max(0, word.start + offsetSec),
    end: Math.max(0, word.end + offsetSec),
  };
}

function shiftEvent(event: TinyAsrStreamEvent, offsetSec: number): TinyAsrStreamEvent {
  const shift = (words: readonly TinyAsrWord[]): readonly TinyAsrWord[] =>
    words.map((word) => shiftWord(word, offsetSec));
  if (event.type === 'partial') return { ...event, open: shift(event.open), tail: shift(event.tail) };
  return { ...event, words: shift(event.words) };
}

/** Câu bị cắt vì quá dài chứ người nói chưa dừng: bỏ dấu lửng để phần sau nối tiếp được. */
function dropCutMark(event: TinyAsrStreamEvent): TinyAsrStreamEvent {
  const last = event.type === 'commit' ? event.words.at(-1) : undefined;
  if (event.type !== 'commit' || !last) return event;
  const text = last.text.replace(TRAILING_ELLIPSIS_REGEX, '');
  return { ...event, words: [...event.words.slice(0, -1), { ...last, text }] };
}

/**
 * Một lượt nghe liền mạch. Bên trong có thể mở nhiều phiên nhận diện nối nhau để phần chưa chốt không quá dài,
 * nhưng mốc giây trả ra luôn tính từ đầu lượt nghe.
 */
export class LiveRecognizer {
  private speech: ActiveSpeech | null = null;
  private heardSamples = 0;
  private offsetSec = 0;
  private hasOpenWords = false;

  constructor(private readonly bridge: TinyAsrWasmBridge) {}

  start(file: string, lang: TinyAsrLanguageCode): readonly TinyAsrStreamEvent[] {
    const flushed = this.finish();
    const rule = getSpeechWindowRule(lang);
    this.heardSamples = 0;
    this.openSession({ file, lang, rule, window: rule && new SpeechWindow(rule) });
    return flushed;
  }

  push(samples: Float32Array): readonly TinyAsrStreamEvent[] {
    if (!this.speech) return [];
    const { window } = this.speech;
    this.heardSamples += samples.length;
    const shouldCut = window?.hear(samples) ?? false;
    const events = this.shift(this.bridge.pushSamples(samples));
    this.trackOpenWords(window, events);
    if (!shouldCut) return events;
    if (this.hasOpenWords) return [...events, ...this.cut(this.speech)];
    window?.settle(0);
    return events;
  }

  finish(): readonly TinyAsrStreamEvent[] {
    this.speech = null;
    return this.shift(this.bridge.finishSession());
  }

  private cut(speech: ActiveSpeech): readonly TinyAsrStreamEvent[] {
    const events = this.finish().map(dropCutMark);
    speech.window?.settle(0);
    this.openSession(speech);
    return events;
  }

  private openSession(speech: ActiveSpeech): void {
    this.bridge.startSession(speech.file, speech.lang, speech.rule?.clockSpeed);
    this.hasOpenWords = false;
    const leadInSec = speech.rule?.leadInSec ?? 0;
    this.offsetSec = this.heardSec() - leadInSec;
    this.speech = speech;
    this.bridge.pushSamples(new Float32Array(leadInSec * TINYASR_TARGET_SAMPLE_RATE));
  }

  private trackOpenWords(window: SpeechWindow | null, events: readonly TinyAsrStreamEvent[]): void {
    for (const event of events) {
      if (event.type === 'partial') {
        this.hasOpenWords = event.open.length + event.tail.length > 0;
        continue;
      }
      const end = event.words.at(-1)?.end;
      if (end !== undefined) window?.settle(this.heardSec() - end);
    }
  }

  private heardSec(): number {
    return this.heardSamples / TINYASR_TARGET_SAMPLE_RATE;
  }

  private shift(events: readonly TinyAsrStreamEvent[]): readonly TinyAsrStreamEvent[] {
    if (this.offsetSec === 0) return events;
    return events.map((event) => shiftEvent(event, this.offsetSec));
  }
}
