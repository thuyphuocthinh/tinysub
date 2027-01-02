/** Chạy trong mọi khung mà TinySub với tới: chỉ đọc vị trí video và tua, không đọc nội dung trang. */
import { toWebOrigin, type PlayerReport } from '../domain/embedded-player';
import { PRACTICE_PORT, type PracticeCommand, type PracticeEvent } from '../domain/practice';
import { findActiveAnchorElement, findActiveMedia } from './overlay-media';
import { OverlayVideoClock } from './overlay-video-clock';
import { PracticePlayer } from './practice-player';

export interface PlayerBridge {
  readonly inspect: (moments: readonly number[]) => Omit<PlayerReport, 'frameId'>;
  readonly seek: (seconds: number) => boolean;
}

export interface PlayerBridgeScope {
  __TINYSUB_PLAYER__?: PlayerBridge;
}

const PLAYING_BONUS = 4;

function areaOf(element: Element): number {
  const { width, height } = element.getBoundingClientRect();
  return width * height;
}

function scoreMedia(media: HTMLMediaElement): number {
  return Math.max(1, areaOf(media)) * (media.paused ? 1 : PLAYING_BONUS);
}

function findBlockedFrame(): Pick<PlayerReport, 'blockedOrigin' | 'blockedArea'> {
  const frame = findActiveAnchorElement();
  const origin = frame instanceof HTMLIFrameElement ? toWebOrigin(frame.src) : null;
  if (!frame || origin === null || origin === window.location.origin) {
    return { blockedOrigin: null, blockedArea: 0 };
  }
  return { blockedOrigin: origin, blockedArea: areaOf(frame) };
}

function createPlayerBridge(): PlayerBridge {
  const clock = new OverlayVideoClock();
  return {
    inspect: (moments) => {
      const media = findActiveMedia();
      if (!media) return { score: 0, seconds: [], ...findBlockedFrame() };
      const { seconds } = clock.timesAt(moments);
      return { score: scoreMedia(media), seconds, blockedOrigin: null, blockedArea: 0 };
    },
    seek: (seconds) => {
      const media = findActiveMedia();
      if (!media) return false;
      media.currentTime = Math.max(0, seconds);
      return true;
    },
  };
}

let practice: PracticePlayer | null = null;

/** Đứt kết nối nghĩa là người dùng đã thoát. */
function handlePracticePort(port: chrome.runtime.Port): void {
  if (port.name !== PRACTICE_PORT) return;
  const report = (event: PracticeEvent): void => port.postMessage(event);
  // Chỉ một cửa sổ được luyện trên cùng một video.
  practice?.leave();
  const media = findActiveMedia();
  if (!media) {
    report({ type: 'ended', reason: 'blocked' });
    return;
  }
  const player = new PracticePlayer(media, report);
  practice = player;
  port.onMessage.addListener((command: PracticeCommand) => {
    if (command.type === 'play') player.play(command.plan);
    else if (command.type === 'rate') player.setRate(command.rate);
    else player.stop();
  });
  port.onDisconnect.addListener(() => player.leave());
}

const scope = globalThis as PlayerBridgeScope;
if (!scope.__TINYSUB_PLAYER__) {
  scope.__TINYSUB_PLAYER__ = createPlayerBridge();
  chrome.runtime.onConnect.addListener(handlePracticePort);
}
