import type {
  CommittedSpeechChunk,
  TinyAsrInputLanguage,
  TranscriptCue,
} from '../domain/tinyasr.types';
import { getElapsedOffsetSec, toVideoKey } from '../domain/transcript-history';
import { resolveCueTiming, type CueTiming } from '../domain/video-timeline';
import {
  appendLateCue,
  appendSessionCue,
  beginSessionTranscript,
  readSessionTranscript,
} from './session-store';
import { queryTabVideoTimes } from './tab-bridge';

interface TabMeta {
  readonly title: string;
  readonly videoKey: string | null;
  readonly isPrivate: boolean;
}

interface LeftSession {
  readonly id: string;
  readonly leftAt: number;
}

let clockStartedAt = 0;
let leftSession: LeftSession | null = null;

/** Chỉ đọc được địa chỉ và tiêu đề của tab mà người dùng đã mở TinySub (activeTab). */
async function describeTab(tabId: number): Promise<TabMeta> {
  try {
    const tab = await chrome.tabs.get(tabId);
    return { title: tab.title ?? '', videoKey: toVideoKey(tab.url), isPrivate: tab.incognito };
  } catch (error: unknown) {
    console.warn('TinySub tab details unavailable:', error);
    // Không chắc có phải cửa sổ ẩn danh hay không thì không ghi xuống đĩa.
    return { title: '', videoKey: null, isPrivate: true };
  }
}

async function openSession(
  tabId: number,
  lang: TinyAsrInputLanguage,
  title: string,
  meta: TabMeta,
): Promise<void> {
  const now = Date.now();
  const { videoKey, isPrivate } = meta;
  const record = await beginSessionTranscript({ tabId, lang, title, videoKey, isPrivate, now });
  clockStartedAt = now - getElapsedOffsetSec(record) * 1_000;
}

export async function openTranscript(
  tabId: number,
  lang: TinyAsrInputLanguage,
  title: string,
): Promise<void> {
  leftSession = null;
  const meta = await describeTab(tabId);
  await openSession(tabId, lang, title || meta.title, meta);
}

interface VideoChange {
  readonly tabId: number;
  readonly lang: TinyAsrInputLanguage;
  readonly url: string;
  /** Việc phải xong khi phiên của video cũ vẫn đang mở. */
  readonly beforeSwitch: () => Promise<void>;
}

/** Trang như YouTube đổi video mà không tải lại: tách phiên để hai video không lẫn vào nhau. */
export async function followVideoChange(change: VideoChange): Promise<void> {
  const { tabId, lang, url, beforeSwitch } = change;
  const videoKey = toVideoKey(url);
  const current = await readSessionTranscript();
  if (videoKey === null || videoKey === current.videoKey) return;
  leftSession = { id: current.id, leftAt: Date.now() };
  await beforeSwitch();
  // Tiêu đề lúc này vẫn là của video cũ; sẽ điền khi có câu đầu tiên.
  await openSession(tabId, lang, '', { title: '', videoKey, isPrivate: current.isPrivate });
}

/** Mốc của từng câu tính theo lúc câu được nói; trang không có video thì tính theo giờ của phiên. */
async function resolveTimings(
  tabId: number,
  chunks: readonly CommittedSpeechChunk[],
): Promise<readonly CueTiming[]> {
  const moments = chunks.flatMap((chunk) => [chunk.startAt, chunk.endAt]);
  const { seconds, seekable } = await queryTabVideoTimes(tabId, moments);
  const toElapsed = (at: number): number =>
    clockStartedAt > 0 ? Math.max(0, (at - clockStartedAt) / 1_000) : 0;
  return chunks.map((chunk, index) => {
    const startSec = seconds[index * 2] ?? toElapsed(chunk.startAt);
    const endSec = seconds[index * 2 + 1] ?? toElapsed(chunk.endAt);
    return resolveCueTiming(startSec, endSec, (chunk.endAt - chunk.startAt) / 1_000, seekable);
  });
}

function isFromLeftSession(chunk: CommittedSpeechChunk): boolean {
  return leftSession !== null && (chunk.startAt + chunk.endAt) / 2 < leftSession.leftAt;
}

async function recordLateChunks(
  chunks: readonly CommittedSpeechChunk[],
): Promise<readonly TranscriptCue[]> {
  const cues: TranscriptCue[] = [];
  const sessionId = leftSession?.id;
  if (!sessionId) return cues;
  for (const { text, parts, startAt, endAt } of chunks) {
    const spokenSec = (endAt - startAt) / 1_000;
    const cue = await appendLateCue({ sessionId, text, parts, spokenSec, now: Date.now() });
    if (cue) cues.push(cue);
  }
  return cues;
}

/** Trả về các mục đã ghi; hai mảnh gộp thành một mục thì chỉ trả bản mới nhất. */
export async function recordCommittedChunks(
  tabId: number,
  lang: TinyAsrInputLanguage,
  allChunks: readonly CommittedSpeechChunk[],
): Promise<readonly TranscriptCue[]> {
  const late = await recordLateChunks(allChunks.filter(isFromLeftSession));
  const chunks = allChunks.filter((chunk) => !isFromLeftSession(chunk));
  if (chunks.length === 0) return late;
  const [timings, current] = await Promise.all([
    resolveTimings(tabId, chunks),
    readSessionTranscript(),
  ]);
  const now = Date.now();
  const fallbackTitle = current.title ? undefined : (await describeTab(tabId)).title;
  const recorded = new Map(late.map((cue) => [cue.id, cue]));
  for (const [index, timing] of timings.entries()) {
    const { text = '', parts } = chunks[index] ?? {};
    const { cue } = await appendSessionCue({ tabId, lang, text, parts, timing, now, fallbackTitle });
    if (cue) recorded.set(cue.id, cue);
  }
  return [...recorded.values()];
}
