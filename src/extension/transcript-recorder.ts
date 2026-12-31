import type {
  CommittedSpeechChunk,
  TinyAsrInputLanguage,
  TranscriptCue,
} from '../domain/tinyasr.types';
import { getElapsedOffsetSec, toVideoKey } from '../domain/transcript-history';
import { appendSessionCue, beginSessionTranscript, readSessionTranscript } from './session-store';
import { queryTabVideoTime } from './tab-bridge';

interface TabMeta {
  readonly title: string;
  readonly videoKey: string | null;
  readonly isPrivate: boolean;
}

let clockStartedAt = 0;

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
  const meta = await describeTab(tabId);
  await openSession(tabId, lang, title || meta.title, meta);
}

/** Trang như YouTube đổi video mà không tải lại: tách phiên để hai video không lẫn vào nhau. */
export async function followVideoChange(
  tabId: number,
  lang: TinyAsrInputLanguage,
  url: string,
): Promise<void> {
  const videoKey = toVideoKey(url);
  const current = await readSessionTranscript();
  if (videoKey === null || videoKey === current.videoKey) return;
  // Tiêu đề lúc này vẫn là của video cũ; sẽ điền khi có câu đầu tiên.
  await openSession(tabId, lang, '', { title: '', videoKey, isPrivate: current.isPrivate });
}

/** Trả về các mục đã ghi; hai mảnh gộp thành một mục thì chỉ trả bản mới nhất. */
export async function recordCommittedChunks(
  tabId: number,
  lang: TinyAsrInputLanguage,
  chunks: readonly CommittedSpeechChunk[],
): Promise<readonly TranscriptCue[]> {
  const [videoTime, current] = await Promise.all([
    queryTabVideoTime(tabId),
    readSessionTranscript(),
  ]);
  const now = Date.now();
  const elapsedSec = clockStartedAt > 0 ? Math.max(0, (now - clockStartedAt) / 1_000) : 0;
  const fallbackTitle = current.title ? undefined : (await describeTab(tabId)).title;
  const recorded = new Map<string, TranscriptCue>();
  for (const chunk of chunks) {
    const base = { tabId, lang, videoTime, elapsedSec, now, fallbackTitle };
    const { cue } = await appendSessionCue({ ...base, chunk });
    if (cue) recorded.set(cue.id, cue);
  }
  return [...recorded.values()];
}
