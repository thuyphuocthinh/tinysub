import { getMessages } from '../domain/i18n';
import { toLineExcerpt } from '../domain/screen-line';
import type { RuntimeMessage } from '../domain/tinyasr.types';
import {
  applySettings,
  changeSessionLanguage,
  getSnapshot,
  handleOffscreenStatus,
  handleOffscreenSubtitle,
  handlePracticeChange,
  handleTabRemoved,
  handleTabUpdated,
  retryTranslation,
  showActiveTabToast,
  startTabSubtitles,
  stopTabSubtitles,
  toggleTabSubtitles,
} from './session-controller';
import { findBlockedPlayer, findPlayerFrame } from './player-frames';
import { watchPractice } from './practice-session';
import { pinScreenLine } from './screen-line-pin';
import {
  clearAllTranscripts,
  deletePastSession,
  clearSessionTranscript,
  restoreClearedTranscript,
  toggleSessionCueBookmark,
} from './session-store';
import { ensureOffscreenDocument, loadSavedSettings, seekTabVideo } from './tab-bridge';

const BOOKMARK_COMMAND = 'bookmark-current-cue';
const TOGGLE_COMMAND = 'toggle-subtitles';
const DONE = { ok: true } as const;

async function handleBookmarkCommand(): Promise<void> {
  const [{ status, text }, settings] = await Promise.all([pinScreenLine(), loadSavedSettings()]);
  const copy = getMessages(settings.locale).overlay;
  const line = toLineExcerpt(text);
  const toastByStatus = {
    pinned: copy.bookmarkedToast(line),
    already: copy.alreadyBookmarkedToast(line),
    none: copy.noCueToBookmarkToast,
  } as const;
  await showActiveTabToast(toastByStatus[status]);
}

async function handleBackgroundMessage(
  message: Extract<RuntimeMessage, { target: 'background' }>,
): Promise<unknown> {
  switch (message.type) {
    case 'GET_STATUS':
      return getSnapshot();
    case 'OPEN_OFFSCREEN':
      await ensureOffscreenDocument();
      return DONE;
    case 'START_TAB_SUBTITLES':
      return startTabSubtitles(message);
    case 'STOP_TAB_SUBTITLES':
      return stopTabSubtitles();
    case 'SEEK_TAB_VIDEO':
      return seekTabVideo(message.tabId, message.seconds);
    case 'FIND_BLOCKED_PLAYER':
      return { origin: await findBlockedPlayer(message.tabId) };
    case 'FIND_PLAYER_FRAME':
      return { frameId: await findPlayerFrame(message.tabId) };
    case 'CLEAR_TRANSCRIPT':
      return clearSessionTranscript();
    case 'UPDATE_SETTINGS':
      await applySettings(message.settings);
      return DONE;
    case 'SET_SESSION_LANGUAGE':
      await changeSessionLanguage(message.lang);
      return DONE;
    case 'RETRY_TRANSLATION':
      await retryTranslation();
      return DONE;
    case 'TOGGLE_CUE_BOOKMARK':
      await toggleSessionCueBookmark(message.cueId);
      return DONE;
    case 'DELETE_PAST_SESSION':
      return deletePastSession(message.sessionId);
    case 'RESTORE_TRANSCRIPT':
      await restoreClearedTranscript();
      return DONE;
    case 'CLEAR_ALL_TRANSCRIPTS':
      await clearAllTranscripts();
      return DONE;
    case 'OFFSCREEN_STATUS':
      await handleOffscreenStatus(message);
      return DONE;
    case 'OFFSCREEN_SUBTITLE':
      await handleOffscreenSubtitle(message);
      return DONE;
  }
}

chrome.runtime.onMessage.addListener((message: RuntimeMessage, _sender, sendResponse) => {
  if (!message || message.target !== 'background') return false;
  void (async () => {
    try {
      const result = await handleBackgroundMessage(message);
      sendResponse(result);
    } catch (error: unknown) {
      sendResponse({ error: error instanceof Error ? error.message : String(error) });
    }
  })();
  return true;
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === BOOKMARK_COMMAND) void handleBookmarkCommand();
  if (command === TOGGLE_COMMAND && tab) void toggleTabSubtitles(tab);
});

watchPractice((practising) => void handlePracticeChange(practising));

chrome.tabs.onRemoved.addListener((tabId) => void handleTabRemoved(tabId));
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => void handleTabUpdated(tabId, changeInfo));
