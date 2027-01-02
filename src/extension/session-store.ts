import {
  bookmarkLatestCue,
  mergeCommittedCue,
  setCueTranslation,
  toggleCueBookmark,
} from '../domain/cue-builder';
import type { LinePart } from '../domain/line-part';
import {
  HISTORY_SAVE_FAILED_KEY,
  SESSION_TRANSCRIPT_STORAGE_KEY,
  TRANSCRIPT_HISTORY_STORAGE_KEY,
  type SessionTranscriptRecord,
  type TinyAsrInputLanguage,
  type TranscriptCue,
} from '../domain/tinyasr.types';
import {
  beginSession,
  isAlreadyHeard,
  normalizeHistory,
  normalizeRecord,
  replaceReplayedCues,
  upsertHistory,
  type IncomingSession,
} from '../domain/transcript-history';
import type { CueTiming } from '../domain/video-timeline';

const CLEARED_TRANSCRIPT_KEY = 'tinysub_cleared_transcript';
const HISTORY_SAVE_INTERVAL_MS = 10_000;
/** Dài hơn 10 giây hiện nút Hoàn tác một chút để cú bấm cuối vẫn kịp. */
const CLEARED_RETENTION_MS = 12_000;

let mutationQueue: Promise<unknown> = Promise.resolve();
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let clearedTimer: ReturnType<typeof setTimeout> | null = null;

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
  return normalizeRecord(stored[SESSION_TRANSCRIPT_STORAGE_KEY]);
}

async function readHistory(): Promise<readonly SessionTranscriptRecord[]> {
  const stored = await chrome.storage.local.get(TRANSCRIPT_HISTORY_STORAGE_KEY);
  return normalizeHistory(stored[TRANSCRIPT_HISTORY_STORAGE_KEY]);
}

/** Hết chỗ lưu không được làm hỏng phiên đang chạy: chỉ bật cờ để Side Panel báo người dùng. */
async function writeHistory(history: readonly SessionTranscriptRecord[]): Promise<void> {
  let failed = false;
  try {
    await chrome.storage.local.set({ [TRANSCRIPT_HISTORY_STORAGE_KEY]: history });
  } catch (error: unknown) {
    failed = true;
    console.warn('TinySub transcript history not saved:', error);
  }
  await chrome.storage.session.set({ [HISTORY_SAVE_FAILED_KEY]: failed });
}

async function saveCurrentToHistory(): Promise<void> {
  const current = await readSessionTranscript();
  if (current.isPrivate || !current.id) return;
  await writeHistory(upsertHistory(await readHistory(), current));
}

/** Gộp nhiều câu vào một lần ghi đĩa; phiên đang chạy vẫn luôn đầy đủ trong storage.session. */
function scheduleHistorySave(): void {
  if (saveTimer !== null) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void enqueue(saveCurrentToHistory);
  }, HISTORY_SAVE_INTERVAL_MS);
}

export function flushTranscriptHistory(): Promise<void> {
  if (saveTimer !== null) clearTimeout(saveTimer);
  saveTimer = null;
  return enqueue(saveCurrentToHistory);
}

async function writeSessionTranscript(record: SessionTranscriptRecord): Promise<void> {
  await chrome.storage.session.set({ [SESSION_TRANSCRIPT_STORAGE_KEY]: record });
  scheduleHistorySave();
}

export function beginSessionTranscript(incoming: IncomingSession): Promise<SessionTranscriptRecord> {
  return enqueue(async () => {
    const current = await readSessionTranscript();
    const next = beginSession(current, await readHistory(), incoming);
    await writeHistory(next.history);
    await writeSessionTranscript(next.record);
    return next.record;
  });
}

export interface AppendCueParams {
  readonly tabId: number;
  readonly lang: TinyAsrInputLanguage;
  readonly text: string;
  readonly translatedText?: string;
  readonly parts?: readonly LinePart[];
  readonly timing: CueTiming;
  readonly now: number;
  /** Dùng khi trang chuyển video mà lúc đó tiêu đề chưa kịp đổi. */
  readonly fallbackTitle?: string;
}

export interface AppendCueResult {
  readonly record: SessionTranscriptRecord;
  readonly cue: TranscriptCue | null;
}

export function appendSessionCue(params: AppendCueParams): Promise<AppendCueResult> {
  return enqueue(async () => {
    const current = await readSessionTranscript();
    if (isAlreadyHeard(current.cues, { text: params.text, ...params.timing })) {
      return { record: current, cue: null };
    }
    const merged = mergeCommittedCue(current.cues, {
      text: params.text,
      translatedText: params.translatedText,
      ...params.timing,
      createdAt: params.now,
      ...(params.parts ? { parts: params.parts } : {}),
    });
    const nextCues = replaceReplayedCues(merged);
    const next: SessionTranscriptRecord = {
      ...current,
      tabId: params.tabId,
      lang: params.lang,
      title: current.title || (params.fallbackTitle ?? ''),
      cues: nextCues,
    };
    await writeSessionTranscript(next);
    // Nghe lại một phần câu đã có thì không có mục mới nào để dịch.
    const added = nextCues.at(-1);
    return { record: next, cue: added && added.id === merged.at(-1)?.id ? added : null };
  });
}

export interface LateCueParams {
  readonly sessionId: string;
  readonly text: string;
  readonly parts?: readonly LinePart[];
  readonly spokenSec: number;
  readonly now: number;
}

/**
 * Câu nói trước khi đổi video nhưng nhận diện xong sau đó: ghi vào phiên cũ. Trình phát đã nạp video
 * mới nên không hỏi được vị trí cũ, xếp câu ngay sau câu cuối.
 */
export function appendLateCue(params: LateCueParams): Promise<TranscriptCue | null> {
  const { sessionId, text, parts, spokenSec, now } = params;
  return enqueue(async () => {
    const current = await readSessionTranscript();
    const history = await readHistory();
    const target = [current, ...history].find((item) => item.id === sessionId);
    const last = target?.cues.at(-1);
    if (!target || !last) return null;
    const cues = mergeCommittedCue(target.cues, {
      text,
      startSec: last.endSec,
      endSec: last.endSec + spokenSec,
      seekable: last.seekable,
      createdAt: now,
      ...(parts ? { parts } : {}),
    });
    const next = { ...target, cues };
    if (target === current) await writeSessionTranscript(next);
    else await writeHistory(history.map((item) => (item === target ? next : item)));
    return cues.at(-1) ?? null;
  });
}

/** Câu cần sửa có thể đã được cất cùng phiên trước (đổi video, hoặc ghim từ lịch sử). */
function updateCues(
  cueId: string,
  update: (cues: readonly TranscriptCue[]) => readonly TranscriptCue[],
): Promise<void> {
  return enqueue(async () => {
    const hasCue = (record: SessionTranscriptRecord): boolean =>
      record.cues.some((cue) => cue.id === cueId);
    const current = await readSessionTranscript();
    if (hasCue(current)) {
      await writeSessionTranscript({ ...current, cues: update(current.cues) });
      return;
    }
    const history = await readHistory();
    if (!history.some(hasCue)) return;
    await writeHistory(
      history.map((item) => (hasCue(item) ? { ...item, cues: update(item.cues) } : item)),
    );
  });
}

export function updateSessionCueTranslation(cueId: string, translatedText: string): Promise<void> {
  return updateCues(cueId, (cues) => setCueTranslation(cues, cueId, translatedText));
}

export function toggleSessionCueBookmark(cueId: string): Promise<void> {
  return updateCues(cueId, (cues) => toggleCueBookmark(cues, cueId));
}

export function pinSessionCue(cueId: string): Promise<void> {
  return updateCues(cueId, (cues) =>
    cues.map((cue) => (cue.id === cueId ? { ...cue, bookmarked: true } : cue)),
  );
}

export function bookmarkSessionLatestCue(): Promise<{
  readonly changed: boolean;
  readonly cue: TranscriptCue | null;
}> {
  return enqueue(async () => {
    const current = await readSessionTranscript();
    const result = bookmarkLatestCue(current.cues);
    if (result.changed) await writeSessionTranscript({ ...current, cues: result.cues });
    return { changed: result.changed, cue: result.bookmarkedCue };
  });
}

function scheduleClearedRemoval(): void {
  if (clearedTimer !== null) clearTimeout(clearedTimer);
  clearedTimer = setTimeout(() => {
    clearedTimer = null;
    void chrome.storage.session.remove(CLEARED_TRANSCRIPT_KEY);
  }, CLEARED_RETENTION_MS);
}

/** Xoá phiên hiện tại (cả bản trên đĩa), giữ tạm trong bộ nhớ để Hoàn tác. */
export function clearSessionTranscript(): Promise<{ readonly count: number }> {
  return enqueue(async () => {
    const current = await readSessionTranscript();
    if (current.cues.length === 0) return { count: 0 };
    await chrome.storage.session.set({ [CLEARED_TRANSCRIPT_KEY]: current });
    scheduleClearedRemoval();
    await writeSessionTranscript({ ...current, cues: [] });
    await saveCurrentToHistory();
    return { count: current.cues.length };
  });
}

/** Xoá một phiên đã cất; dùng chung chỗ giữ tạm nên Hoàn tác đưa phiên về lại lịch sử. */
export function deletePastSession(sessionId: string): Promise<{ readonly count: number }> {
  return enqueue(async () => {
    const history = await readHistory();
    const target = history.find((item) => item.id === sessionId);
    if (!target) return { count: 0 };
    await chrome.storage.session.set({ [CLEARED_TRANSCRIPT_KEY]: target });
    scheduleClearedRemoval();
    await writeHistory(history.filter((item) => item.id !== sessionId));
    return { count: target.cues.length };
  });
}

export function restoreClearedTranscript(): Promise<void> {
  return enqueue(async () => {
    const stored = await chrome.storage.session.get(CLEARED_TRANSCRIPT_KEY);
    const cleared = normalizeRecord(stored[CLEARED_TRANSCRIPT_KEY]);
    if (cleared.cues.length === 0) return;
    const current = await readSessionTranscript();
    if (current.id === cleared.id) {
      await writeSessionTranscript({ ...current, cues: [...cleared.cues, ...current.cues] });
      await saveCurrentToHistory();
    } else {
      await writeHistory(upsertHistory(await readHistory(), cleared));
    }
    await chrome.storage.session.remove(CLEARED_TRANSCRIPT_KEY);
  });
}

export function clearAllTranscripts(): Promise<void> {
  return enqueue(async () => {
    const current = await readSessionTranscript();
    await chrome.storage.session.remove(CLEARED_TRANSCRIPT_KEY);
    await writeSessionTranscript({ ...current, cues: [] });
    await writeHistory([]);
  });
}
