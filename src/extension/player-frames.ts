/** Nói chuyện với trình phát nằm trong khung nhúng của tab. */
import {
  listBlockedOrigins,
  pickPlayer,
  toPermissionPattern,
  toVideoTimes,
  type PlayerReport,
} from '../domain/embedded-player';
import type { VideoTimes } from '../domain/video-timeline';
import type { PlayerBridgeScope } from './player-bridge';

const BRIDGE_FILE = 'player-bridge.js';

/** Chrome tự bỏ qua các khung chưa được phép. Chạy lại nhiều lần cũng không sao. */
export async function injectPlayerBridge(tabId: number): Promise<void> {
  try {
    await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: [BRIDGE_FILE] });
  } catch (error: unknown) {
    console.warn('TinySub player bridge skipped:', error);
  }
}

async function readReports(
  tabId: number,
  moments: readonly number[],
): Promise<readonly PlayerReport[]> {
  // Trình phát có thể được nạp sau khi bật phụ đề.
  await injectPlayerBridge(tabId);
  try {
    const frames = await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      func: (at: readonly number[]) =>
        (globalThis as PlayerBridgeScope).__TINYSUB_PLAYER__?.inspect(at) ?? null,
      args: [moments],
    });
    return frames.flatMap(({ frameId, result }) => (result ? [{ ...result, frameId }] : []));
  } catch (error: unknown) {
    console.warn('TinySub player lookup skipped:', error);
    return [];
  }
}

export async function queryFrameVideoTimes(
  tabId: number,
  moments: readonly number[],
): Promise<VideoTimes> {
  return toVideoTimes(pickPlayer(await readReports(tabId, moments)), moments.length);
}

export async function seekFrameVideo(tabId: number, seconds: number): Promise<boolean> {
  const player = pickPlayer(await readReports(tabId, []));
  if (!player) return false;
  const [frame] = await chrome.scripting.executeScript({
    target: { tabId, frameIds: [player.frameId] },
    func: (to: number) => (globalThis as PlayerBridgeScope).__TINYSUB_PLAYER__?.seek(to) ?? false,
    args: [seconds],
  });
  return frame?.result === true;
}

/** Khung đang giữ video, để Side Panel nối thẳng tới đó; `null` là không với tới video nào. */
export async function findPlayerFrame(tabId: number): Promise<number | null> {
  return pickPlayer(await readReports(tabId, []))?.frameId ?? null;
}

/** Trang đang giữ trình phát mà người dùng chưa cho phép; `null` là không cần hỏi. */
export async function findBlockedPlayer(tabId: number): Promise<string | null> {
  for (const origin of listBlockedOrigins(await readReports(tabId, []))) {
    const allowed = await chrome.permissions.contains({ origins: [toPermissionPattern(origin)] });
    if (!allowed) return origin;
  }
  return null;
}
