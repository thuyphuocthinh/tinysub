import { PRACTICE_PORT, type PracticeCommand, type PracticeEvent } from '../../domain/practice';
import type { RuntimeMessage } from '../../domain/tinyasr.types';

/** Chờ video về chỗ cũ rồi mới nghe lại, kẻo câu vừa luyện lọt vào lịch sử. */
const RESUME_LISTENING_MS = 150;

async function findFrame(tabId: number): Promise<number | null> {
  const message: RuntimeMessage = { target: 'background', type: 'FIND_PLAYER_FRAME', tabId };
  const reply = (await chrome.runtime.sendMessage(message)) as { readonly frameId?: number | null };
  return reply.frameId ?? null;
}

/**
 * Giữ hai kết nối: một tới trang chạy nền để tạm ngưng phụ đề, một tới khung có video để phát câu.
 * Side Panel bị đóng thì Chrome tự cắt cả hai, nên video và phụ đề luôn trở lại như cũ.
 */
export class PracticeClient {
  private readonly quiet = chrome.runtime.connect({ name: PRACTICE_PORT });
  private player: chrome.runtime.Port | null = null;
  /** Bấm trước khi nối xong thì gửi bù sau. */
  private waiting: PracticeCommand | null = null;
  private closed = false;

  constructor(private readonly onEvent: (event: PracticeEvent) => void) {}

  async open(tabId: number): Promise<void> {
    const frameId = await findFrame(tabId).catch((error: unknown) => {
      console.warn('[TinySub sidepanel] Player lookup failed:', error);
      return null;
    });
    if (this.closed) return;
    if (frameId === null) {
      this.onEvent({ type: 'ended', reason: 'blocked' });
      return;
    }
    const player = chrome.tabs.connect(tabId, { name: PRACTICE_PORT, frameId });
    this.player = player;
    player.onMessage.addListener((event: PracticeEvent) => {
      if (!this.closed) this.onEvent(event);
    });
    // Trang bị đóng hoặc tải lại trong lúc luyện.
    player.onDisconnect.addListener(() => {
      if (!this.closed) this.onEvent({ type: 'ended', reason: 'viewer' });
    });
    if (this.waiting) player.postMessage(this.waiting);
  }

  send(command: PracticeCommand): void {
    if (this.closed) return;
    if (this.player) this.player.postMessage(command);
    else if (command.type !== 'rate') this.waiting = command;
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.player?.disconnect();
    window.setTimeout(() => this.quiet.disconnect(), RESUME_LISTENING_MS);
  }
}
