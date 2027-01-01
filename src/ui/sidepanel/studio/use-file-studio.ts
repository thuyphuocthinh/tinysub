import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import {
  updateCueText,
  updateCueTranslationText,
  validateStudioFile,
  type StudioFileValidationError,
} from '../../../domain/file-cue-builder';
import { getMessages, type AppMessages } from '../../../domain/i18n';
import {
  DEFAULT_SETTINGS,
  type AppLocale,
  type TinyAsrInputLanguage,
  type TinyAsrLanguageCode,
  type TranscriptCue,
  type TranslationMode,
  type TranslationState,
  type TranslationTargetLanguage,
} from '../../../domain/tinyasr.types';
import { AudioDecodeError } from '../../../engine/audio-file-decoder';
import {
  transcribeLocalMediaFile,
  translateStudioCuesBatch,
  type FileJobProgress,
} from '../../../engine/file-transcriber.client';
import { prepareTranslationPack } from '../../../engine/translator.service';

export type StudioPhase = 'idle' | 'processing' | 'ready' | 'error';

const VIDEO_EXTENSIONS = ['.mp4', '.webm', '.mov', '.mkv'] as const;

interface StudioJobState {
  readonly phase: StudioPhase;
  readonly progress: FileJobProgress | null;
  readonly detectedLang: TinyAsrLanguageCode | null;
  readonly translationState: TranslationState;
  readonly cues: readonly TranscriptCue[];
  readonly speedLabel: string | null;
  readonly errorMessage: string | null;
  readonly noticeMessage: string | null;
}

const INITIAL_JOB_STATE: StudioJobState = {
  phase: 'idle',
  progress: null,
  detectedLang: null,
  translationState: 'off',
  cues: [],
  speedLabel: null,
  errorMessage: null,
  noticeMessage: null,
};

function isVideoFile(file: File): boolean {
  if (file.type.toLowerCase().startsWith('video/')) return true;
  const lower = file.name.toLowerCase();
  return VIDEO_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

function mapValidationError(reason: StudioFileValidationError, copy: AppMessages['studio']): string {
  if (reason === 'empty_file') return copy.errorEmptyFile;
  if (reason === 'file_too_large') return copy.errorFileTooLarge;
  return copy.errorUnsupportedFormat;
}

function mapJobError(error: unknown, copy: AppMessages['studio']): string {
  if (error instanceof AudioDecodeError) {
    return error.code === 'empty_audio' ? copy.errorEmptyAudio : copy.errorDecodeFailed;
  }
  return copy.errorGeneric;
}

function formatSpeedMultiplier(durationSec: number, elapsedSec: number): string {
  if (durationSec <= 0 || elapsedSec <= 0) return `${elapsedSec.toFixed(1)}s`;
  const ratio = durationSec / elapsedSec;
  if (ratio >= 1.5) return `${Math.round(ratio)}× · ${elapsedSec.toFixed(1)}s`;
  return `${elapsedSec.toFixed(1)}s`;
}

export interface FileStudioState {
  readonly file: File | null;
  readonly mediaUrl: string | null;
  readonly isVideo: boolean;
  readonly lang: TinyAsrInputLanguage;
  readonly detectedLang: TinyAsrLanguageCode | null;
  readonly translateTo: TranslationTargetLanguage;
  readonly translationMode: TranslationMode;
  readonly translationState: TranslationState;
  readonly phase: StudioPhase;
  readonly progress: FileJobProgress | null;
  readonly cues: readonly TranscriptCue[];
  readonly speedLabel: string | null;
  readonly errorMessage: string | null;
  readonly noticeMessage: string | null;
  readonly currentTime: number;
  readonly mediaRef: RefObject<HTMLMediaElement | null>;
  readonly setLang: (lang: TinyAsrInputLanguage) => void;
  readonly setTranslateTo: (target: TranslationTargetLanguage) => void;
  readonly setTranslationMode: (mode: TranslationMode) => void;
  readonly selectFile: (picked: File) => void;
  readonly resetFile: () => void;
  readonly startTranscription: () => Promise<void>;
  readonly downloadAndTranslateExisting: () => Promise<void>;
  readonly retranslateWithMode: (mode: TranslationMode) => Promise<void>;
  readonly cancelTranscription: () => void;
  readonly playFrom: (seconds: number) => void;
  readonly syncMediaTime: (seconds: number) => void;
  readonly editCue: (cueId: string, nextText: string, nextTranslated?: string) => void;
  readonly dismissNotice: () => void;
}

function useStudioMediaSelection(params: {
  readonly locale: AppLocale;
  readonly abortRef: RefObject<AbortController | null>;
  readonly onResetJob: (errorMessage?: string) => void;
}) {
  const { locale, abortRef, onResetJob } = params;
  const [file, setFile] = useState<File | null>(null);
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const urlRef = useRef<string | null>(null);
  urlRef.current = mediaUrl;

  useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current); }, []);

  const replaceMediaUrl = useCallback((nextUrl: string | null) => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = nextUrl;
    setMediaUrl(nextUrl);
  }, []);

  const selectFile = useCallback((picked: File): void => {
    const check = validateStudioFile(picked.name, picked.type, picked.size);
    if (!check.ok) {
      onResetJob(mapValidationError(check.reason, getMessages(locale).studio));
      return;
    }
    abortRef.current?.abort();
    replaceMediaUrl(URL.createObjectURL(picked));
    setFile(picked);
    onResetJob();
  }, [locale, abortRef, replaceMediaUrl, onResetJob]);

  const resetFile = useCallback((): void => {
    abortRef.current?.abort();
    replaceMediaUrl(null);
    setFile(null);
    onResetJob();
  }, [abortRef, replaceMediaUrl, onResetJob]);

  return { file, mediaUrl, selectFile, resetFile };
}

async function executeStudioJob(params: {
  readonly file: File;
  readonly lang: TinyAsrInputLanguage;
  readonly translateTo: TranslationTargetLanguage;
  readonly translationMode: TranslationMode;
  readonly locale: AppLocale;
  readonly abortRef: RefObject<AbortController | null>;
  readonly setJob: (updater: (cur: StudioJobState) => StudioJobState) => void;
}): Promise<void> {
  const { file, lang, translateTo, translationMode, locale, abortRef, setJob } = params;
  abortRef.current?.abort();
  const controller = new AbortController();
  abortRef.current = controller;

  setJob(() => ({
    ...INITIAL_JOB_STATE,
    phase: 'processing',
    detectedLang: lang === 'auto' ? null : lang,
    progress: { stage: 'decoding', percent: 0 },
  }));

  if (lang !== 'auto' && translateTo !== 'off') {
    await prepareTranslationPack(lang, translateTo, { mode: translationMode });
  }

  try {
    const result = await transcribeLocalMediaFile({
      file, lang, translateTo, translationMode, signal: controller.signal,
      onProgress: (progress) => setJob((cur) => ({ ...cur, progress })),
      onDetectedLang: (detectedLang) => setJob((cur) => ({ ...cur, detectedLang })),
      onCuesUpdate: (cues) => setJob((cur) => ({ ...cur, cues })),
    });
    if (controller.signal.aborted) return;
    setJob((cur) => ({
      ...cur,
      phase: 'ready',
      progress: null,
      cues: result.cues,
      translationState: result.translationState,
      speedLabel: formatSpeedMultiplier(result.durationSec, result.elapsedSec),
      noticeMessage:
        result.translationState === 'unavailable' ? getMessages(locale).popup.translationUnavailable : null,
    }));
  } catch (error: unknown) {
    if (controller.signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
      setJob((cur) => ({ ...cur, phase: 'idle', progress: null }));
      return;
    }
    setJob((cur) => ({ ...cur, phase: 'error', progress: null, errorMessage: mapJobError(error, getMessages(locale).studio) }));
  } finally {
    if (abortRef.current === controller) abortRef.current = null;
  }
}

async function executeExistingCueTranslation(params: {
  readonly cues: readonly TranscriptCue[];
  readonly sourceLang: TinyAsrLanguageCode;
  readonly targetLang: TranslationTargetLanguage;
  readonly mode: TranslationMode;
  readonly locale: AppLocale;
  readonly abortRef: RefObject<AbortController | null>;
  readonly setJob: (updater: (cur: StudioJobState) => StudioJobState) => void;
}): Promise<void> {
  const { cues, sourceLang, targetLang, mode, locale, abortRef, setJob } = params;
  abortRef.current?.abort();
  const controller = new AbortController();
  abortRef.current = controller;

  setJob((cur) => ({
    ...cur,
    phase: 'processing',
    noticeMessage: null,
    progress: { stage: 'translating', percent: 0, translatedDone: 0, translatedTotal: cues.length },
  }));

  try {
    const prepState = await prepareTranslationPack(sourceLang, targetLang, { mode });
    if (controller.signal.aborted) return;
    if (prepState !== 'ready') {
      setJob((cur) => ({
        ...cur,
        phase: 'ready',
        progress: null,
        translationState: 'unavailable',
        noticeMessage: getMessages(locale).popup.translationUnavailable,
      }));
      return;
    }
    const res = await translateStudioCuesBatch({
      cues, sourceLang, targetLang, mode, signal: controller.signal,
      onProgress: (progress) => setJob((cur) => ({ ...cur, progress })),
      onCuesUpdate: (next) => setJob((cur) => ({ ...cur, cues: next })),
    });
    if (controller.signal.aborted) return;
    setJob((cur) => ({ ...cur, phase: 'ready', progress: null, cues: res.cues, translationState: res.state }));
  } catch (error: unknown) {
    if (controller.signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
      setJob((cur) => ({ ...cur, phase: 'ready', progress: null }));
      return;
    }
    setJob((cur) => ({ ...cur, phase: 'ready', progress: null, noticeMessage: getMessages(locale).popup.translationUnavailable }));
  } finally {
    if (abortRef.current === controller) abortRef.current = null;
  }
}

function seekAndPlayMedia(mediaRef: RefObject<HTMLMediaElement | null>, seconds: number): void {
  const media = mediaRef.current;
  if (!media) return;
  media.currentTime = Math.max(0, seconds);
  void media.play().catch((err: unknown) => console.warn('TinySub studio playback skipped:', err));
}

function applyCueEdit(
  cues: readonly TranscriptCue[],
  cueId: string,
  nextText: string,
  nextTranslated?: string,
): readonly TranscriptCue[] {
  const withText = updateCueText(cues, cueId, nextText);
  return nextTranslated === undefined ? withText : updateCueTranslationText(withText, cueId, nextTranslated);
}

function canRetranslateJob(job: StudioJobState, targetLang: TranslationTargetLanguage): boolean {
  return (
    job.phase !== 'processing' &&
    job.detectedLang !== null &&
    targetLang !== 'off' &&
    targetLang !== job.detectedLang &&
    job.cues.length > 0
  );
}

export function useFileStudio(locale: AppLocale): FileStudioState {
  const [lang, setLang] = useState<TinyAsrInputLanguage>('auto');
  const [translateTo, setTranslateTo] = useState<TranslationTargetLanguage>('off');
  const [translationMode, setTranslationMode] = useState<TranslationMode>(DEFAULT_SETTINGS.translationMode);
  const [job, setJob] = useState<StudioJobState>(INITIAL_JOB_STATE);
  const [currentTime, setCurrentTime] = useState(0);
  const mediaRef = useRef<HTMLMediaElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => () => abortRef.current?.abort(), []);

  const handleMediaReset = useCallback((errorMessage?: string): void => {
    if (errorMessage) {
      setJob((cur) => ({ ...cur, errorMessage }));
      return;
    }
    setJob(INITIAL_JOB_STATE);
    setCurrentTime(0);
  }, []);

  const { file, mediaUrl, selectFile, resetFile } = useStudioMediaSelection({
    locale, abortRef, onResetJob: handleMediaReset,
  });

  const startTranscription = useCallback(async (): Promise<void> => {
    if (file && job.phase !== 'processing') {
      await executeStudioJob({ file, lang, translateTo, translationMode, locale, abortRef, setJob });
    }
  }, [file, job.phase, lang, translateTo, translationMode, locale]);

  const runExistingTranslation = useCallback(async (mode: TranslationMode): Promise<void> => {
    if (!canRetranslateJob(job, translateTo) || !job.detectedLang) return;
    await executeExistingCueTranslation({ cues: job.cues, sourceLang: job.detectedLang, targetLang: translateTo, mode, locale, abortRef, setJob });
  }, [job, translateTo, locale]);

  const retranslateWithMode = useCallback(async (nextMode: TranslationMode): Promise<void> => {
    setTranslationMode(nextMode);
    if (nextMode === translationMode && job.translationState === 'ready') return;
    await runExistingTranslation(nextMode);
  }, [translationMode, job.translationState, runExistingTranslation]);

  return {
    file, mediaUrl, isVideo: file ? isVideoFile(file) : false,
    lang, translateTo, translationMode, ...job, currentTime, mediaRef,
    setLang, setTranslateTo, setTranslationMode, selectFile, resetFile,
    startTranscription, retranslateWithMode,
    downloadAndTranslateExisting: () => runExistingTranslation(translationMode),
    cancelTranscription: () => abortRef.current?.abort(),
    playFrom: (seconds: number) => seekAndPlayMedia(mediaRef, seconds),
    syncMediaTime: setCurrentTime,
    editCue: (id, text, trans) => setJob((cur) => ({ ...cur, cues: applyCueEdit(cur.cues, id, text, trans) })),
    dismissNotice: () => setJob((cur) => ({ ...cur, noticeMessage: null })),
  };
}
