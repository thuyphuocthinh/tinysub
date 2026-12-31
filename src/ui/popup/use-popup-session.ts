import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import {
  DEFAULT_SETTINGS,
  type RuntimeMessage,
  type SubtitleSessionStatus,
  type TabSessionSnapshot,
  type TinyAsrLanguageCode,
  type TinySubSettings,
} from '../../domain/tinyasr.types';

const SETTINGS_STORAGE_KEY = 'tinysub_settings';
const STATUS_POLL_INTERVAL_MS = 500;
const FONT_SIZE_PRESETS = [16, 20, 24, 28] as const;

const INITIAL_SNAPSHOT: TabSessionSnapshot = {
  tabId: null,
  status: 'idle',
  lang: DEFAULT_SETTINGS.lang,
  errorMessage: null,
};

function snapFontSizeToPreset(fontSizePx: number): number {
  let nearest: number = FONT_SIZE_PRESETS[1];
  let bestDelta = Math.abs(fontSizePx - nearest);
  for (const preset of FONT_SIZE_PRESETS) {
    const delta = Math.abs(fontSizePx - preset);
    if (delta < bestDelta) {
      bestDelta = delta;
      nearest = preset;
    }
  }
  return nearest;
}

async function sendBackground<T>(
  message: Extract<RuntimeMessage, { target: 'background' }>,
): Promise<T> {
  return chrome.runtime.sendMessage(message) as Promise<T>;
}

async function readSavedSettings(): Promise<TinySubSettings> {
  const stored = await chrome.storage.local.get(SETTINGS_STORAGE_KEY);
  const saved = stored[SETTINGS_STORAGE_KEY] as Partial<TinySubSettings> | undefined;
  return {
    lang: saved?.lang ?? DEFAULT_SETTINGS.lang,
    fontSizePx: snapFontSizeToPreset(saved?.fontSizePx ?? DEFAULT_SETTINGS.fontSizePx),
    backdrop: saved?.backdrop ?? DEFAULT_SETTINGS.backdrop,
  };
}

function isRunningOnTab(snapshot: TabSessionSnapshot, activeTabId: number | null): boolean {
  if (activeTabId === null || snapshot.tabId !== activeTabId) return false;
  return snapshot.status === 'loading' || snapshot.status === 'listening';
}

function resolveDisplayStatus(
  snapshot: TabSessionSnapshot,
  runningHere: boolean,
): SubtitleSessionStatus {
  if (snapshot.status === 'error') return 'error';
  if (runningHere) return snapshot.status;
  return 'idle';
}

async function requestToggle(
  activeTabId: number,
  runningHere: boolean,
  lang: TinyAsrLanguageCode,
): Promise<TabSessionSnapshot> {
  if (runningHere) {
    return sendBackground<TabSessionSnapshot>({ target: 'background', type: 'STOP_TAB_SUBTITLES' });
  }
  return sendBackground<TabSessionSnapshot>({
    target: 'background',
    type: 'START_TAB_SUBTITLES',
    tabId: activeTabId,
    lang,
  });
}

function useSessionSync(params: {
  readonly settingsRef: RefObject<TinySubSettings>;
  readonly onHydrated: (tabId: number | null, settings: TinySubSettings, snap: TabSessionSnapshot) => void;
  readonly onSnapshot: (snap: TabSessionSnapshot) => void;
}): void {
  const { settingsRef, onHydrated, onSnapshot } = params;
  const hydratedRef = useRef(onHydrated);
  const snapshotRef = useRef(onSnapshot);
  hydratedRef.current = onHydrated;
  snapshotRef.current = onSnapshot;

  useEffect(() => {
    let disposed = false;

    const loadInitial = async (): Promise<void> => {
      const [tabs, savedSettings, initialSnapshot] = await Promise.all([
        chrome.tabs.query({ active: true, currentWindow: true }),
        readSavedSettings(),
        sendBackground<TabSessionSnapshot>({ target: 'background', type: 'GET_STATUS' }),
      ]);
      if (disposed) return;
      settingsRef.current = savedSettings;
      hydratedRef.current(tabs[0]?.id ?? null, savedSettings, initialSnapshot);
    };

    void loadInitial();

    const intervalId = window.setInterval(() => {
      void sendBackground<TabSessionSnapshot>({ target: 'background', type: 'GET_STATUS' })
        .then((next) => {
          if (!disposed) snapshotRef.current(next);
        })
        .catch((error: unknown) => {
          if (!disposed) console.warn('[TinySub popup] Status poll skipped:', error);
        });
    }, STATUS_POLL_INTERVAL_MS);

    return () => {
      disposed = true;
      window.clearInterval(intervalId);
    };
  }, [settingsRef]);
}

export interface PopupSessionState {
  readonly activeTabId: number | null;
  readonly settings: TinySubSettings;
  readonly displayStatus: SubtitleSessionStatus;
  readonly runningHere: boolean;
  readonly errorMessage: string | null;
  readonly busy: boolean;
  readonly updateSettings: (patch: Partial<TinySubSettings>) => Promise<void>;
  readonly toggleSubtitles: () => Promise<void>;
}

export function usePopupSession(): PopupSessionState {
  const [activeTabId, setActiveTabId] = useState<number | null>(null);
  const [settings, setSettings] = useState<TinySubSettings>(DEFAULT_SETTINGS);
  const [snapshot, setSnapshot] = useState<TabSessionSnapshot>(INITIAL_SNAPSHOT);
  const [busy, setBusy] = useState(false);
  const settingsRef = useRef<TinySubSettings>(DEFAULT_SETTINGS);

  useSessionSync({
    settingsRef,
    onHydrated: (tabId, savedSettings, initialSnapshot) => {
      setActiveTabId(tabId);
      setSettings(savedSettings);
      setSnapshot(initialSnapshot);
    },
    onSnapshot: setSnapshot,
  });

  const runningHere = isRunningOnTab(snapshot, activeTabId);
  const displayStatus = resolveDisplayStatus(snapshot, runningHere);

  const updateSettings = useCallback(async (patch: Partial<TinySubSettings>): Promise<void> => {
    const nextSettings: TinySubSettings = { ...settingsRef.current, ...patch };
    settingsRef.current = nextSettings;
    setSettings(nextSettings);
    await sendBackground({ target: 'background', type: 'UPDATE_SETTINGS', settings: nextSettings });
  }, []);

  const toggleSubtitles = useCallback(async (): Promise<void> => {
    if (activeTabId === null || busy) return;
    setBusy(true);
    try {
      const next = await requestToggle(activeTabId, runningHere, settingsRef.current.lang);
      setSnapshot(next);
    } finally {
      setBusy(false);
    }
  }, [activeTabId, busy, runningHere]);

  return {
    activeTabId,
    settings,
    displayStatus,
    runningHere,
    errorMessage: snapshot.errorMessage,
    busy,
    updateSettings,
    toggleSubtitles,
  };
}
