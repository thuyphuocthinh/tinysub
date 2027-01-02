import {
  EMPTY_SESSION_TRANSCRIPT,
  type SessionTranscriptRecord,
  type TinyAsrInputLanguage,
  type TranscriptCue,
} from './tinyasr.types';

export const MAX_HISTORY_SESSIONS = 10;

const IGNORED_URL_PARAMS = ['t', 'start', 'time_continue', 'si', 'pp'] as const;
const REPLAY_OVERLAP_RATIO = 0.5;
const REPLAY_TEXT_RATIO = 0.5;
const HEARD_TIME_RATIO = 0.7;
const HEARD_TEXT_RATIO = 0.6;
/** Ngắn hơn mức này so với mục cũ thì chỉ là nghe lại một phần của mục đó. */
const PARTIAL_REPLAY_RATIO = 0.75;
/** Chữ viết không dùng khoảng trắng được so theo từng ký tự, còn lại so theo từ. */
const TOKEN_REGEX =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]|[\p{L}\p{N}]+/gu;

export interface IncomingSession {
  readonly tabId: number;
  readonly lang: TinyAsrInputLanguage;
  readonly title: string;
  readonly videoKey: string | null;
  readonly isPrivate: boolean;
  readonly now: number;
}

export interface SessionTransition {
  readonly record: SessionTranscriptRecord;
  readonly history: readonly SessionTranscriptRecord[];
}

/** Nhận diện một video qua URL, bỏ mốc thời gian để mở lại ở đoạn khác vẫn là cùng video. */
export function toVideoKey(url: string | undefined): string | null {
  if (!url || !/^https?:/i.test(url)) return null;
  try {
    const parsed = new URL(url);
    // YouTube: cùng một video có thể mở kèm danh sách phát hoặc không.
    const youtubeId = parsed.searchParams.get('v');
    if (youtubeId && /(^|\.)youtube\.com$/.test(parsed.hostname)) return `youtube:${youtubeId}`;
    for (const name of IGNORED_URL_PARAMS) parsed.searchParams.delete(name);
    parsed.searchParams.sort();
    const query = parsed.searchParams.toString();
    // Trang dùng hash làm đường dẫn (#/bai-2): mỗi hash là một video khác nhau.
    const route = /^#!?\//.test(parsed.hash) ? parsed.hash : '';
    return `${parsed.host}${parsed.pathname}${query ? `?${query}` : ''}${route}`;
  } catch {
    return null;
  }
}

/** Địa chỉ để mở lại video từ định danh đã lưu; null khi bản ghi không có địa chỉ dùng được. */
export function toVideoUrl(videoKey: string | null): string | null {
  if (!videoKey) return null;
  const youtubeId = /^youtube:(.+)$/.exec(videoKey)?.[1];
  if (youtubeId) return `https://www.youtube.com/watch?v=${encodeURIComponent(youtubeId)}`;
  const protocol = /^(localhost|127\.0\.0\.1)[:/]/.test(videoKey) ? 'http' : 'https';
  try {
    return new URL(`${protocol}://${videoKey}`).href;
  } catch {
    return null;
  }
}

/** Bản đến 0.3.6 có thể lưu nhiều câu chung một mã, khiến Side Panel không gỡ được câu cũ. */
function withUniqueIds(cues: readonly TranscriptCue[]): readonly TranscriptCue[] {
  const used = new Set<string>();
  return cues.map((cue) => {
    let id = cue.id;
    for (let copy = 2; used.has(id); copy += 1) id = `${cue.id}-${copy}`;
    used.add(id);
    return id === cue.id ? cue : { ...cue, id };
  });
}

/** Bù trường còn thiếu và sửa mã trùng của bản ghi do phiên bản cũ lưu. */
export function normalizeRecord(value: unknown): SessionTranscriptRecord {
  if (typeof value !== 'object' || value === null) return EMPTY_SESSION_TRANSCRIPT;
  const candidate = value as Partial<SessionTranscriptRecord>;
  if (!Array.isArray(candidate.cues)) return EMPTY_SESSION_TRANSCRIPT;
  return { ...EMPTY_SESSION_TRANSCRIPT, ...candidate, cues: withUniqueIds(candidate.cues) };
}

export function normalizeHistory(value: unknown): readonly SessionTranscriptRecord[] {
  if (!Array.isArray(value)) return [];
  return value.map(normalizeRecord).filter((record) => record.id && record.cues.length > 0);
}

function trimHistory(
  history: readonly SessionTranscriptRecord[],
): readonly SessionTranscriptRecord[] {
  const kept = [...history];
  while (kept.length > MAX_HISTORY_SESSIONS) {
    // Phiên đầu danh sách là phiên vừa ghi nên luôn được giữ.
    const hasPin = kept.map((item) => item.cues.some((cue) => cue.bookmarked));
    const removable = hasPin.lastIndexOf(false);
    if (removable <= 0) break;
    kept.splice(removable, 1);
  }
  return kept;
}

/** Phiên mới nhất đứng đầu; phiên trống hoặc ẩn danh không bao giờ nằm trong lịch sử. */
export function upsertHistory(
  history: readonly SessionTranscriptRecord[],
  record: SessionTranscriptRecord,
): readonly SessionTranscriptRecord[] {
  if (record.isPrivate || !record.id) return history;
  const others = history.filter((item) => item.id !== record.id);
  return record.cues.length > 0 ? trimHistory([record, ...others]) : others;
}

/** Cùng video thì ghi tiếp phiên cũ, khác video thì cất phiên cũ và mở phiên trống. */
export function beginSession(
  current: SessionTranscriptRecord,
  storedHistory: readonly SessionTranscriptRecord[],
  incoming: IncomingSession,
): SessionTransition {
  const { tabId, lang, title, videoKey, isPrivate, now } = incoming;
  const history = upsertHistory(storedHistory, current);
  const isSameVideo = (item: SessionTranscriptRecord): boolean =>
    videoKey !== null && item.videoKey === videoKey && item.isPrivate === isPrivate;

  const candidates = isPrivate ? [current] : [current, ...history];
  const previous = candidates.find((item) => item.cues.length > 0 && isSameVideo(item));
  if (previous) {
    return { record: { ...previous, tabId, lang, title: title || previous.title }, history };
  }
  const id = `session-${now}`;
  return {
    record: { id, tabId, lang, title, videoKey, isPrivate, startedAt: now, cues: [] },
    history,
  };
}

function tokenize(text: string): readonly string[] {
  return text.toLowerCase().match(TOKEN_REGEX) ?? [];
}

function isReplayOf(old: TranscriptCue, latest: TranscriptCue): boolean {
  if (!old.seekable) return false;
  const overlap = Math.min(old.endSec, latest.endSec) - Math.max(old.startSec, latest.startSec);
  if (overlap <= (old.endSec - old.startSec) * REPLAY_OVERLAP_RATIO) return false;
  const oldTokens = tokenize(old.text);
  if (oldTokens.length === 0) return false;
  const latestTokens = new Set(tokenize(latest.text));
  const shared = oldTokens.filter((token) => latestTokens.has(token)).length;
  return shared / oldTokens.length >= REPLAY_TEXT_RATIO;
}

type HeardSpan = Pick<TranscriptCue, 'text' | 'startSec' | 'endSec' | 'seekable'>;

/**
 * Đoạn video này đã có trong lịch sử thì không ghi thêm. Câu có thể bị ngắt khác lần trước nên so với
 * tất cả câu cũ nằm trong khoảng đó. Phải giống cả chữ vì quảng cáo giữa video cũng chạy từ giây 0.
 */
export function isAlreadyHeard(cues: readonly TranscriptCue[], incoming: HeardSpan): boolean {
  const { text, startSec, endSec, seekable } = incoming;
  const tokens = tokenize(text);
  if (!seekable || tokens.length === 0) return false;
  const overlapOf = (cue: TranscriptCue): number =>
    Math.min(cue.endSec, endSec) - Math.max(cue.startSec, startSec);
  const nearby = cues.filter((cue) => cue.seekable && overlapOf(cue) > 0);
  const coveredSec = nearby.reduce((sum, cue) => sum + overlapOf(cue), 0);
  if (coveredSec < (endSec - startSec) * HEARD_TIME_RATIO) return false;
  const known = new Set(nearby.flatMap((cue) => tokenize(cue.text)));
  return tokens.filter((token) => known.has(token)).length >= tokens.length * HEARD_TEXT_RATIO;
}

/** Nghe lại một phần của mục dài: mục cũ đầy đủ hơn nên không được thay. */
function isPartOf(latest: TranscriptCue, old: TranscriptCue): boolean {
  const latestSec = latest.endSec - latest.startSec;
  return latestSec < (old.endSec - old.startSec) * PARTIAL_REPLAY_RATIO && isReplayOf(latest, old);
}

/**
 * Tua lại xem đoạn cũ: câu mới nhất thay câu cũ cùng lúc và cùng nội dung, giữ dấu ghim; nếu nó
 * chỉ là một phần của mục cũ thì bỏ câu mới. Phải giống cả nội dung vì quảng cáo giữa video cũng chạy từ giây 0.
 */
export function replaceReplayedCues(cues: readonly TranscriptCue[]): readonly TranscriptCue[] {
  const latest = cues.at(-1);
  if (!latest?.seekable) return cues;
  const older = cues.slice(0, -1);
  if (older.some((cue) => cue.seekable && isPartOf(latest, cue))) return older;
  const replayed = older.filter((cue) => isReplayOf(cue, latest));
  if (replayed.length === 0) return cues;
  const bookmarked = latest.bookmarked || replayed.some((cue) => cue.bookmarked);
  return [...older.filter((cue) => !replayed.includes(cue)), { ...latest, bookmarked }];
}

/** Mốc nối tiếp cho nguồn không tua được, để phiên ghi tiếp không quay về 00:00. */
export function getElapsedOffsetSec(record: SessionTranscriptRecord): number {
  return record.cues.reduce((max, cue) => (cue.seekable ? max : Math.max(max, cue.endSec)), 0);
}
