import { buildCuesFromTimedWords } from '../domain/file-cue-builder';
import {
  getLanguagePack,
  type TinyAsrInputLanguage,
  type TinyAsrLanguageCode,
  type TinyAsrWord,
  type TranscriptCue,
  type TranslationMode,
  type TranslationState,
  type TranslationTargetLanguage,
  type WorkerCommand,
} from '../domain/tinyasr.types';
import { LID_CANDIDATES_CSV } from '../domain/translation-policy';
import { loadLidModelBuffer } from './asset-cache';
import { decodeAudioFileToPcm16k } from './audio-file-decoder';
import { createRecognizerWorker, loadRecognizerLanguage, startRecognizer, waitForWorkerEvent } from './recognizer-worker';
import { OnDeviceTranslatorService } from './translator.service';

const MAX_LID_SAMPLE_LENGTH = 640_000;
/** Tệp càng dài thì dựng lại danh sách càng lâu: chỉ cập nhật màn hình theo nhịp, và nghỉ gấp nhiều lần lúc làm. */
const MIN_PREVIEW_GAP_MS = 800;
const PREVIEW_REST_RATIO = 10;

export type FileJobStage =
  | 'decoding'
  | 'loading'
  | 'detecting'
  | 'transcribing'
  | 'translating';

export interface FileJobProgress {
  readonly stage: FileJobStage;
  readonly percent: number;
  readonly translatedDone?: number;
  readonly translatedTotal?: number;
}

export interface FileTranscribeOptions {
  readonly file: File;
  readonly lang: TinyAsrInputLanguage;
  readonly translateTo: TranslationTargetLanguage;
  readonly translationMode: TranslationMode;
  readonly signal: AbortSignal;
  readonly onProgress: (progress: FileJobProgress) => void;
  readonly onDetectedLang: (lang: TinyAsrLanguageCode) => void;
  readonly onCuesUpdate: (cues: readonly TranscriptCue[]) => void;
}

export interface FileTranscribeResult {
  readonly lang: TinyAsrLanguageCode;
  readonly cues: readonly TranscriptCue[];
  readonly durationSec: number;
  readonly elapsedSec: number;
  readonly translationState: TranslationState;
}

function assertNotAborted(signal: AbortSignal): void {
  if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
}

async function detectLanguageWithWorker(
  worker: Worker,
  pcm16k: Float32Array,
  signal: AbortSignal,
): Promise<TinyAsrLanguageCode> {
  const lidBuf = await loadLidModelBuffer(signal);
  assertNotAborted(signal);
  const loadedPromise = waitForWorkerEvent(worker, 'lid_loaded', signal);
  worker.postMessage({ type: 'lid_model', buffer: lidBuf } satisfies WorkerCommand, [lidBuf]);
  await loadedPromise;

  const probeSlice = pcm16k.slice(0, Math.min(pcm16k.length, MAX_LID_SAMPLE_LENGTH));
  const detectedPromise = waitForWorkerEvent(worker, 'detected_lang', signal);
  worker.postMessage(
    {
      type: 'detect_file_lang',
      samples: probeSlice,
      candidates: LID_CANDIDATES_CSV,
    } satisfies WorkerCommand,
    [probeSlice.buffer],
  );
  const event = await detectedPromise;
  return event.lang;
}

export async function translateStudioCuesBatch(params: {
  readonly cues: readonly TranscriptCue[];
  readonly sourceLang: TinyAsrLanguageCode;
  readonly targetLang: TranslationTargetLanguage;
  readonly mode: TranslationMode;
  readonly signal: AbortSignal;
  readonly onProgress: (progress: FileJobProgress) => void;
  readonly onCuesUpdate: (cues: readonly TranscriptCue[]) => void;
}): Promise<{ readonly cues: readonly TranscriptCue[]; readonly state: TranslationState }> {
  const { cues, sourceLang, targetLang, mode, signal, onProgress, onCuesUpdate } = params;
  if (targetLang === 'off' || targetLang === sourceLang || cues.length === 0) {
    return { cues, state: 'off' };
  }

  const translator = new OnDeviceTranslatorService();
  try {
    const state = await translator.configure(sourceLang, targetLang, mode);
    assertNotAborted(signal);
    if (state !== 'ready') return { cues, state };

    const updated = [...cues];
    for (let idx = 0; idx < updated.length; idx++) {
      assertNotAborted(signal);
      const cue = updated[idx];
      if (!cue) continue;
      const translated = await translator.translate(cue.text);
      assertNotAborted(signal);
      if (translated) updated[idx] = { ...cue, translatedText: translated };
      const done = idx + 1;
      onProgress({
        stage: 'translating',
        percent: Math.round((done / updated.length) * 100),
        translatedDone: done,
        translatedTotal: updated.length,
      });
      onCuesUpdate([...updated]);
    }
    return { cues: updated, state: 'ready' };
  } finally {
    translator.dispose();
  }
}

function createPreview(
  words: readonly TinyAsrWord[],
  onCuesUpdate: (cues: readonly TranscriptCue[]) => void,
): () => void {
  let nextAt = 0;
  return () => {
    const startedAt = performance.now();
    if (startedAt < nextAt) return;
    onCuesUpdate(buildCuesFromTimedWords(words));
    const spentMs = performance.now() - startedAt;
    nextAt = startedAt + Math.max(MIN_PREVIEW_GAP_MS, spentMs * PREVIEW_REST_RATIO);
  };
}

async function runWorkerFileJob(params: {
  readonly worker: Worker;
  readonly pcm16k: Float32Array;
  readonly lang: TinyAsrInputLanguage;
  readonly signal: AbortSignal;
  readonly onProgress: (progress: FileJobProgress) => void;
  readonly onDetectedLang: (lang: TinyAsrLanguageCode) => void;
  readonly onCuesUpdate: (cues: readonly TranscriptCue[]) => void;
}): Promise<{
  readonly lang: TinyAsrLanguageCode;
  readonly cues: readonly TranscriptCue[];
  readonly durationSec: number;
  readonly elapsedSec: number;
}> {
  const { worker, pcm16k, lang, signal, onProgress, onDetectedLang, onCuesUpdate } = params;
  await startRecognizer(worker, signal);

  let resolvedLang: TinyAsrLanguageCode;
  if (lang === 'auto') {
    onProgress({ stage: 'detecting', percent: 0 });
    resolvedLang = await detectLanguageWithWorker(worker, pcm16k, signal);
  } else {
    resolvedLang = lang;
  }
  onDetectedLang(resolvedLang);

  onProgress({ stage: 'loading', percent: 0 });
  await loadRecognizerLanguage(worker, resolvedLang, signal);
  const pack = getLanguagePack(resolvedLang);

  onProgress({ stage: 'transcribing', percent: 0 });
  const accumulatedWords: TinyAsrWord[] = [];
  const showPreview = createPreview(accumulatedWords, onCuesUpdate);
  const donePromise = waitForWorkerEvent(worker, 'file_done', signal, (interim) => {
    if (interim.type !== 'file_words') return;
    accumulatedWords.push(...interim.words);
    onProgress({ stage: 'transcribing', percent: Math.round(interim.progress * 100) });
    showPreview();
  });
  worker.postMessage(
    { type: 'transcribe_file', file: pack.file, lang: pack.code, samples: pcm16k } satisfies WorkerCommand,
    [pcm16k.buffer],
  );
  const finished = await donePromise;
  const cues = buildCuesFromTimedWords(accumulatedWords);
  onCuesUpdate(cues);
  return { lang: resolvedLang, cues, durationSec: finished.durationSec, elapsedSec: finished.elapsedSec };
}

export async function transcribeLocalMediaFile(
  options: FileTranscribeOptions,
): Promise<FileTranscribeResult> {
  const { file, lang, translateTo, translationMode, signal } = options;
  const { onProgress, onDetectedLang, onCuesUpdate } = options;

  onProgress({ stage: 'decoding', percent: 0 });
  let shownPercent = 0;
  const { pcm16k } = await decodeAudioFileToPcm16k(file, {
    signal,
    onProgress: (ratio) => {
      const percent = Math.round(ratio * 100);
      if (percent === shownPercent) return;
      shownPercent = percent;
      onProgress({ stage: 'decoding', percent });
    },
  });

  onProgress({ stage: 'loading', percent: 0 });
  const worker = createRecognizerWorker();
  const handleAbort = (): void => worker.terminate();
  signal.addEventListener('abort', handleAbort, { once: true });

  try {
    const asrResult = await runWorkerFileJob({
      worker,
      pcm16k,
      lang,
      signal,
      onProgress,
      onDetectedLang,
      onCuesUpdate,
    });
    const translated = await translateStudioCuesBatch({
      cues: asrResult.cues,
      sourceLang: asrResult.lang,
      targetLang: translateTo,
      mode: translationMode,
      signal,
      onProgress,
      onCuesUpdate,
    });
    return {
      lang: asrResult.lang,
      cues: translated.cues,
      durationSec: asrResult.durationSec,
      elapsedSec: asrResult.elapsedSec,
      translationState: translated.state,
    };
  } finally {
    signal.removeEventListener('abort', handleAbort);
    worker.terminate();
  }
}
