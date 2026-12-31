import {
  bookmarkLatestCue,
  mergeCommittedCue,
  setCueTranslation,
  toggleCueBookmark,
} from '../domain/cue-builder';
import {
  EMPTY_SESSION_TRANSCRIPT,
  SESSION_TRANSCRIPT_STORAGE_KEY,
  type CommittedSpeechChunk,
  type SessionTranscriptRecord,
  type TinyAsrInputLanguage,
  type TranscriptCue,
  type VideoTimeSnapshot,
} from '../domain/tinyasr.types';

let mutationQueue: Promise<unknown> = Promise.resolve();

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const next = mutationQueue.then(task, task);
  mutationQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

export async function readSessionTranscript(): Promise<SessionTranscriptRecord> {
  const stored = await chrome.storage.session.get(SESSION_TRANSCRIPT_STORAGE_KEY);
  const candidate = stored[SESSION_TRANSCRIPT_STORAGE_KEY] as SessionTranscriptRecord | undefined;
  return candidate ?? EMPTY_SESSION_TRANSCRIPT;
}

async function writeSessionTranscript(record: SessionTranscriptRecord): Promise<void> {
  await chrome.storage.session.set({ [SESSION_TRANSCRIPT_STORAGE_KEY]: record });
}

export function resetSessionTranscript(
  tabId: number,
  lang: TinyAsrInputLanguage,
  title: string,
): Promise<SessionTranscriptRecord> {
  return enqueue(async () => {
    const next: SessionTranscriptRecord = { tabId, lang, title, cues: [] };
    await writeSessionTranscript(next);
    return next;
  });
}

export interface AppendCueParams {
  readonly tabId: number;
  readonly lang: TinyAsrInputLanguage;
  readonly chunk: CommittedSpeechChunk;
  readonly translatedText?: string;
  readonly videoTime: VideoTimeSnapshot;
  readonly elapsedSec: number;
  readonly now: number;
}

export interface AppendCueResult {
  readonly record: SessionTranscriptRecord;
  readonly cue: TranscriptCue | null;
}

export function appendSessionCue(params: AppendCueParams): Promise<AppendCueResult> {
  return enqueue(async () => {
    const current = await readSessionTranscript();
    const endSec = params.videoTime.seekable ? params.videoTime.currentTime : params.elapsedSec;
    const startSec = Math.max(0, endSec - params.chunk.durationSec);
    const nextCues = mergeCommittedCue(current.cues, {
      text: params.chunk.text,
      translatedText: params.translatedText,
      startSec,
      endSec,
      seekable: params.videoTime.seekable,
      createdAt: params.now,
    });
    const next: SessionTranscriptRecord = {
      ...current,
      tabId: params.tabId,
      lang: params.lang,
      cues: nextCues,
    };
    await writeSessionTranscript(next);
    return { record: next, cue: nextCues[nextCues.length - 1] ?? null };
  });
}

export function updateSessionCueTranslation(
  cueId: string,
  translatedText: string,
): Promise<SessionTranscriptRecord> {
  return enqueue(async () => {
    const current = await readSessionTranscript();
    const next: SessionTranscriptRecord = {
      ...current,
      cues: setCueTranslation(current.cues, cueId, translatedText),
    };
    await writeSessionTranscript(next);
    return next;
  });
}

export function toggleSessionCueBookmark(cueId: string): Promise<SessionTranscriptRecord> {
  return enqueue(async () => {
    const current = await readSessionTranscript();
    const next: SessionTranscriptRecord = {
      ...current,
      cues: toggleCueBookmark(current.cues, cueId),
    };
    await writeSessionTranscript(next);
    return next;
  });
}

export function bookmarkSessionLatestCue(): Promise<{
  readonly record: SessionTranscriptRecord;
  readonly changed: boolean;
  readonly hasCue: boolean;
}> {
  return enqueue(async () => {
    const current = await readSessionTranscript();
    const result = bookmarkLatestCue(current.cues);
    const next: SessionTranscriptRecord = { ...current, cues: result.cues };
    if (result.changed) await writeSessionTranscript(next);
    return {
      record: next,
      changed: result.changed,
      hasCue: result.bookmarkedCue !== null,
    };
  });
}

export function clearSessionTranscript(): Promise<SessionTranscriptRecord> {
  return enqueue(async () => {
    const current = await readSessionTranscript();
    const next: SessionTranscriptRecord = { ...current, cues: [] };
    await writeSessionTranscript(next);
    return next;
  });
}
