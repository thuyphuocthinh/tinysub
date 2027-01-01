import { isTranslationBehind } from '../domain/bilingual-sync';
import {
  findSavedLine,
  followCaption,
  isSameLine,
  settleWaitingLine,
  type WaitingLine,
} from '../domain/screen-line';
import type {
  SubtitleDisplayPayload,
  TinyAsrInputLanguage,
  TranscriptCue,
} from '../domain/tinyasr.types';
import {
  bookmarkSessionLatestCue,
  pinSessionCue,
  readSessionTranscript,
  updateSessionCueTranslation,
} from './session-store';
import { recordCommittedChunks } from './transcript-recorder';

/** Câu đang hiện chỉ có thể là một trong vài câu cuối; xa hơn là trùng chữ tình cờ. */
const RECENT_CUES = 8;
const MS_PER_CHAR = 60;
const MIN_LINE_MS = 1_200;
const MAX_LINE_MS = 8_000;

interface ScreenLine {
  readonly caption: string;
  readonly translation: string;
}

interface PendingPin {
  readonly line: WaitingLine;
  readonly translation: string;
  readonly seenAt: number;
}

export interface PinResult {
  readonly status: 'pinned' | 'already' | 'none';
  readonly text: string;
}

let shown: ScreenLine | null = null;
let nextKey = 0;
const pending = new Map<number, PendingPin>();

export function resetScreenLine(): void {
  shown = null;
  pending.clear();
}

export function noteScreenLine(payload: SubtitleDisplayPayload): void {
  const caption = (payload.liveLine || payload.committedLine).trim();
  if (!caption) return;
  const isBehind = isTranslationBehind(caption, payload.translatedFrom ?? '');
  const translation = isBehind ? '' : (payload.translatedLine?.trim() ?? '');
  shown = { caption, translation };
  for (const [key, item] of pending) {
    const line = followCaption(item.line, caption);
    if (line !== item.line) pending.set(key, { ...item, line, translation });
  }
}

/** Ghim câu đang hiện trên video; câu còn đang nói thì ghim khi nó được lưu. */
export async function pinScreenLine(): Promise<PinResult> {
  if (!shown) return pinLatestCue();
  const { caption, translation } = shown;
  const isWaiting = [...pending.values()].some((item) => isSameLine(item.line.caption, caption));
  if (isWaiting) return { status: 'already', text: caption };

  // Ghi chờ trước khi đọc lịch sử, vì câu có thể được chốt đúng lúc đang đọc.
  const key = nextKey++;
  pending.set(key, { line: { caption, guess: null }, translation, seenAt: Date.now() });
  const { cues } = await readSessionTranscript();
  const saved = findSavedLine(cues.slice(-RECENT_CUES), caption);
  if (!saved) return { status: 'pinned', text: caption };
  pending.delete(key);
  if (saved.bookmarked) return { status: 'already', text: saved.text };
  await pinSessionCue(saved.id);
  return { status: 'pinned', text: saved.text };
}

async function pinLatestCue(): Promise<PinResult> {
  const { changed, cue } = await bookmarkSessionLatestCue();
  if (!cue) return { status: 'none', text: '' };
  return { status: changed ? 'pinned' : 'already', text: cue.text };
}

/** Gọi sau mỗi lần lưu câu. `fresh` rỗng khi đang xem lại đoạn đã có trong lịch sử. */
export async function settlePendingPins(fresh: readonly TranscriptCue[]): Promise<void> {
  if (pending.size === 0) return;
  const history = fresh.length === 0 ? (await readSessionTranscript()).cues : [];
  const found: string[] = [];
  for (const [key, item] of pending) {
    const { cue, line } =
      fresh.length === 0
        ? { cue: findSavedLine(history, item.line.caption), line: item.line }
        : settleWaitingLine(item.line, fresh);
    if (cue) {
      pending.delete(key);
      found.push(cue.id);
    } else {
      pending.set(key, { ...item, line });
    }
  }
  for (const id of found) await pinSessionCue(id);
}

/** Dừng hoặc đổi video khi câu đã ghim chưa kịp lưu: lưu đúng phần chữ người xem đã thấy. */
export async function savePendingPins(tabId: number, lang: TinyAsrInputLanguage): Promise<void> {
  const items = [...pending.values()];
  pending.clear();
  for (const { line, translation, seenAt } of items) {
    const text = line.caption;
    const durationMs = Math.min(MAX_LINE_MS, Math.max(MIN_LINE_MS, text.length * MS_PER_CHAR));
    const chunk = { text, startAt: seenAt - durationMs, endAt: seenAt };
    const [added] = await recordCommittedChunks(tabId, lang, [chunk]);
    const cue = added ?? findSavedLine((await readSessionTranscript()).cues, text);
    if (!cue) continue;
    await pinSessionCue(cue.id);
    if (translation && cue.text === text) await updateSessionCueTranslation(cue.id, translation);
  }
}
