import { getMessages } from '../../../domain/i18n';
import { NO_EDITS, type StudioEdits, type StudioOptions } from '../../../domain/studio-draft';
import type {
  AppLocale,
  TinyAsrLanguageCode,
  TranscriptCue,
  TranslationState,
} from '../../../domain/tinyasr.types';
import { AudioDecodeError, type AudioDecodeErrorCode } from '../../../engine/audio-file-decoder';
import {
  transcribeLocalMediaFile,
  translateStudioCuesBatch,
  type FileJobProgress,
} from '../../../engine/file-transcriber.client';
import { prefetchCommonPack, prepareTranslationPack } from '../../../engine/translator.service';

export type StudioPhase = 'idle' | 'processing' | 'ready' | 'error';

export interface StudioJob {
  readonly phase: StudioPhase;
  readonly progress: FileJobProgress | null;
  readonly detectedLang: TinyAsrLanguageCode | null;
  readonly translationState: TranslationState;
  readonly cues: readonly TranscriptCue[];
  readonly edits: StudioEdits;
  readonly speedLabel: string | null;
  readonly errorMessage: string | null;
  readonly noticeMessage: string | null;
}

export const EMPTY_JOB: StudioJob = {
  phase: 'idle',
  progress: null,
  detectedLang: null,
  translationState: 'off',
  cues: [],
  edits: NO_EDITS,
  speedLabel: null,
  errorMessage: null,
  noticeMessage: null,
};

interface JobContext {
  readonly options: StudioOptions;
  readonly locale: AppLocale;
  readonly signal: AbortSignal;
  /** Bỏ qua khi việc này đã bị hủy. */
  readonly update: (change: (job: StudioJob) => Partial<StudioJob>) => void;
}

function describeError(error: unknown, locale: AppLocale): string {
  const copy = getMessages(locale).studio;
  if (!(error instanceof AudioDecodeError)) return copy.errorGeneric;
  const messages: Readonly<Record<AudioDecodeErrorCode, string>> = {
    empty_audio: copy.errorEmptyAudio,
    too_long: copy.errorTooLong,
    decode_failed: copy.errorDecodeFailed,
  };
  return messages[error.code];
}

function formatSpeed(durationSec: number, elapsedSec: number): string {
  const ratio = elapsedSec > 0 ? durationSec / elapsedSec : 0;
  const elapsed = `${elapsedSec.toFixed(1)}s`;
  return ratio >= 1.5 ? `${Math.round(ratio)}× · ${elapsed}` : elapsed;
}

/** Phải gọi ngay khi vừa bấm, Chrome mới cho tải gói dịch. */
async function preparePack({ lang, translateTo, translationMode }: StudioOptions): Promise<void> {
  if (translateTo === 'off') return;
  if (lang === 'auto') await prefetchCommonPack(translateTo);
  else await prepareTranslationPack(lang, translateTo, { mode: translationMode });
}

export async function runTranscription(file: File, context: JobContext): Promise<void> {
  const { options, locale, signal, update } = context;
  const { lang, translateTo, translationMode } = options;
  update(() => ({
    ...EMPTY_JOB,
    phase: 'processing',
    detectedLang: lang === 'auto' ? null : lang,
    progress: { stage: 'decoding', percent: 0 },
  }));
  try {
    await preparePack(options);
    const result = await transcribeLocalMediaFile({
      file, lang, translateTo, translationMode, signal,
      onProgress: (progress) => update(() => ({ progress })),
      onDetectedLang: (detectedLang) => update(() => ({ detectedLang })),
      onCuesUpdate: (cues) => update(() => ({ cues })),
    });
    const unavailable = result.translationState === 'unavailable';
    update(() => ({
      phase: 'ready',
      progress: null,
      cues: result.cues,
      translationState: result.translationState,
      speedLabel: formatSpeed(result.durationSec, result.elapsedSec),
      noticeMessage: unavailable ? getMessages(locale).popup.translationUnavailable : null,
    }));
  } catch (error: unknown) {
    if (!signal.aborted) console.warn('[TinySub sidepanel] File transcription failed:', error);
    update(() => ({ phase: 'error', progress: null, errorMessage: describeError(error, locale) }));
  }
}

/** Dịch lại các câu đã có, không nhận diện lại. */
export async function runTranslation(
  cues: readonly TranscriptCue[],
  sourceLang: TinyAsrLanguageCode,
  context: JobContext,
): Promise<void> {
  const { options, locale, signal, update } = context;
  const { translateTo: targetLang, translationMode: mode } = options;
  const fail = (): void =>
    update(() => ({
      phase: 'ready',
      progress: null,
      translationState: 'unavailable',
      noticeMessage: getMessages(locale).popup.translationUnavailable,
    }));
  update((job) => ({
    phase: 'processing',
    cues,
    noticeMessage: null,
    edits: { ...job.edits, translation: false },
    progress: { stage: 'translating', percent: 0, translatedDone: 0, translatedTotal: cues.length },
  }));
  try {
    if ((await prepareTranslationPack(sourceLang, targetLang, { mode })) !== 'ready') {
      fail();
      return;
    }
    const result = await translateStudioCuesBatch({
      cues, sourceLang, targetLang, mode, signal,
      onProgress: (progress) => update(() => ({ progress })),
      onCuesUpdate: (next) => update(() => ({ cues: next })),
    });
    update(() => ({ phase: 'ready', progress: null, cues: result.cues, translationState: result.state }));
  } catch (error: unknown) {
    if (!signal.aborted) console.warn('[TinySub sidepanel] File translation failed:', error);
    fail();
  }
}
