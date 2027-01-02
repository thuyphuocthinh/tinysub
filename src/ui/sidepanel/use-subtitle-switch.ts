import { useState } from 'react';
import { isRunningStatus, type RuntimeMessage, type TabSessionSnapshot } from '../../domain/tinyasr.types';
import type { SidePanelTranscriptState } from './use-sidepanel-transcript';

type SwitchMessage = Extract<RuntimeMessage, { type: 'START_TAB_SUBTITLES' | 'STOP_TAB_SUBTITLES' }>;

export interface SubtitleSwitch {
  readonly running: boolean;
  readonly busy: boolean;
  readonly toggle: () => Promise<void>;
}

async function nextMessage(running: boolean): Promise<SwitchMessage | null> {
  if (running) return { target: 'background', type: 'STOP_TAB_SUBTITLES' };
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) return null;
  return { target: 'background', type: 'START_TAB_SUBTITLES', tabId: tab.id, title: tab.title };
}

/** Bật cho tab đang mở, dừng thì dừng phiên đang chạy dù nó ở tab nào. */
export function useSubtitleSwitch(session: SidePanelTranscriptState): SubtitleSwitch {
  const [busy, setBusy] = useState(false);
  const running = isRunningStatus(session.status);
  const { syncStatus, clearError } = session;

  const toggle = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    clearError();
    try {
      const message = await nextMessage(running);
      if (message) syncStatus((await chrome.runtime.sendMessage(message)) as TabSessionSnapshot);
    } catch (error: unknown) {
      console.warn('[TinySub sidepanel] Switching subtitles failed:', error);
    } finally {
      setBusy(false);
    }
  };
  return { running, busy, toggle };
}
