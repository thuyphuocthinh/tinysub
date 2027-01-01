import { getMessages } from '../domain/i18n';
import { getLanguagePack, type TinyAsrLanguageCode } from '../domain/tinyasr.types';
import { loadSavedSettings, sendToOverlay } from './tab-bridge';

/** Gói được tải sẵn từ lúc bấm Bật thường xong trong khoảng này, khi đó không cần nhắc. */
const REQUESTED_PACK_GRACE_MS = 20_000;
const MISSING_PACK_GRACE_MS = 2_500;
const PROMPT_DURATION_MS = 12_000;

export interface MissingPack {
  readonly tabId: number;
  readonly source: TinyAsrLanguageCode;
  /** Popup đã yêu cầu tải đúng gói này khi bấm Bật. */
  readonly requested: boolean;
}

let timer: ReturnType<typeof setTimeout> | null = null;
let prompted = false;

export function cancelPackPrompt(): void {
  if (timer !== null) clearTimeout(timer);
  timer = null;
}

/** Mỗi phiên chỉ nhắc một lần. */
export function resetPackPrompt(): void {
  cancelPackPrompt();
  prompted = false;
}

export function schedulePackPrompt(pack: MissingPack): void {
  if (prompted || timer !== null) return;
  const delayMs = pack.requested ? REQUESTED_PACK_GRACE_MS : MISSING_PACK_GRACE_MS;
  timer = setTimeout(() => {
    timer = null;
    prompted = true;
    void showPackPrompt(pack);
  }, delayMs);
}

/** Popup che mất phim khi xem toàn màn hình, và chỉ nói đúng về tab đang mở. */
async function canOpenPopupOver(tabId: number): Promise<boolean> {
  const tab = await chrome.tabs.get(tabId);
  if (!tab.active) return false;
  const { focused, state } = await chrome.windows.get(tab.windowId);
  return focused && state !== 'fullscreen';
}

async function showPackPrompt({ tabId, source }: MissingPack): Promise<void> {
  const { displayMode, locale } = await loadSavedSettings();
  if (displayMode === 'original' || displayMode === 'hidden') return;
  await sendToOverlay(tabId, {
    target: 'overlay',
    type: 'OVERLAY_TOAST',
    message: getMessages(locale).session.packMissing(getLanguagePack(source).label),
    durationMs: PROMPT_DURATION_MS,
  });
  try {
    if (await canOpenPopupOver(tabId)) await chrome.action.openPopup();
  } catch (error: unknown) {
    console.warn('TinySub popup not reopened:', error);
  }
}
