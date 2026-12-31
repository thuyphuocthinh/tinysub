import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { getMessages, resolveLocale } from '../../domain/i18n';
import {
  DEFAULT_SETTINGS,
  type AppLocale,
  type RuntimeMessage,
  type SubtitleSessionStatus,
  type TabSessionSnapshot,
  type TinyAsrLanguageCode,
  type TinySubSettings,
  type TranslationMode,
  type TranslationState,
  type TranslationTargetLanguage,
} from '../../domain/tinyasr.types';
import {
  resolveSubtitleDisplayMode,
  resolveTranslationMode,
} from '../../domain/translation-policy';
import { prepareTranslationPack } from '../../engine/translator.service';

const SETTINGS_STORAGE_KEY = 'tinysub_settings';
const STATUS_POLL_INTERVAL_MS = 500;
const PREPARING_NOTICE_DELAY_MS = 400;
const FONT_SIZE_PRESETS = [16, 20, 24, 28] as const;

const INITIAL_SNAPSHOT: TabSessionSnapshot = {
  tabId: null,
  status: 'idle',
  lang: DEFAULT_SETTINGS.lang,
  detectedLang: null,
  translateTo: DEFAULT_SETTINGS.translateTo,
  translationMode: DEFAULT_SETTINGS.translationMode,
  translationState: 'off',
  translationEngine: 'none',
  errorMessage: null,
};

interface ActiveTabMeta {
  readonly tabId: number | null;
  readonly windowId: number | null;
  readonly title: string;
}

const EMPTY_TAB_META: ActiveTabMeta = { tabId: null, windowId: null, title: '' };

interface PreparePairParams {
  readonly source: TinyAsrLanguageCode | null;
  readonly target: TranslationTargetLanguage;
  readonly mode: TranslationMode;
  readonly locale: AppLocale;
  readonly onPreparing: (flag: boolean) => void;
  readonly onNotice: (text: string | null) => void;
}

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
    locale: resolveLocale(saved?.locale),
    lang: saved?.lang ?? DEFAULT_SETTINGS.lang,
    translateTo: saved?.translateTo ?? DEFAULT_SETTINGS.translateTo,
    translationMode: resolveTranslationMode(saved?.translationMode),
    displayMode: resolveSubtitleDisplayMode(saved?.displayMode),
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
  tab: ActiveTabMeta,
  runningHere: boolean,
  settings: TinySubSettings,
): Promise<TabSessionSnapshot> {
  if (runningHere || tab.tabId === null) {
    return sendBackground<TabSessionSnapshot>({ target: 'background', type: 'STOP_TAB_SUBTITLES' });
  }
  return sendBackground<TabSessionSnapshot>({
    target: 'background',
    type: 'START_TAB_SUBTITLES',
    tabId: tab.tabId,
    lang: settings.lang,
    translateTo: settings.translateTo,
    translationMode: settings.translationMode,
    title: tab.title,
  });
}

function useSessionSync(params: {
  readonly settingsRef: RefObject<TinySubSettings>;
  readonly onHydrated: (
    tab: ActiveTabMeta,
    settings: TinySubSettings,
    snap: TabSessionSnapshot,
  ) => void;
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
      const active = tabs[0];
      const meta: ActiveTabMeta = {
        tabId: active?.id ?? null,
        windowId: active?.windowId ?? null,
        title: active?.title ?? '',
      };
      settingsRef.current = savedSettings;
      hydratedRef.current(meta, savedSettings, initialSnapshot);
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

/** Gói có sẵn thì xong gần như tức thì: chỉ báo "đang tải" khi thật sự phải chờ để popup không giật. */
async function prepareForPair(params: PreparePairParams): Promise<TranslationState> {
  const { source, target, mode, locale, onPreparing, onNotice } = params;
  if (!source || target === 'off') {
    onNotice(null);
    return 'off';
  }
  const noticeTimer = window.setTimeout(() => onPreparing(true), PREPARING_NOTICE_DELAY_MS);
  try {
    const state = await prepareTranslationPack(source, target, { mode });
    onNotice(state === 'unavailable' ? getMessages(locale).popup.translationUnavailable : null);
    return state;
  } finally {
    window.clearTimeout(noticeTimer);
    onPreparing(false);
  }
}

export interface PopupSessionState {
  readonly activeTabId: number | null;
  readonly activeWindowId: number | null;
  readonly settings: TinySubSettings;
  readonly displayStatus: SubtitleSessionStatus;
  readonly runningHere: boolean;
  readonly detectedLang: TinyAsrLanguageCode | null;
  readonly translationState: TranslationState;
  readonly preparingTranslation: boolean;
  readonly localNotice: string | null;
  readonly errorMessage: string | null;
  readonly busy: boolean;
  readonly updateSettings: (patch: Partial<TinySubSettings>) => Promise<void>;
  readonly toggleSubtitles: () => Promise<void>;
  readonly downloadTranslationPack: () => Promise<void>;
}

interface PopupActionsParams {
  readonly tabMeta: ActiveTabMeta;
  readonly runningHere: boolean;
  readonly detectedLang: TinyAsrLanguageCode | null;
  readonly settingsRef: RefObject<TinySubSettings>;
  readonly setSettings: (s: TinySubSettings) => void;
  readonly setSnapshot: (s: TabSessionSnapshot) => void;
  readonly setPreparingTranslation: (flag: boolean) => void;
  readonly setLocalNotice: (msg: string | null) => void;
}

function usePopupActions(params: PopupActionsParams) {
  const { tabMeta, runningHere, detectedLang, settingsRef } = params;
  const { setSettings, setSnapshot, setPreparingTranslation, setLocalNotice } = params;
  const [busy, setBusy] = useState(false);

  const prepareIfNeeded = useCallback(
    (source: TinyAsrLanguageCode | null, cfg: TinySubSettings) =>
      prepareForPair({
        source,
        target: cfg.translateTo,
        mode: cfg.translationMode,
        locale: cfg.locale,
        onPreparing: setPreparingTranslation,
        onNotice: setLocalNotice,
      }),
    [setPreparingTranslation, setLocalNotice],
  );

  const updateSettings = useCallback(
    async (patch: Partial<TinySubSettings>): Promise<void> => {
      const next: TinySubSettings = { ...settingsRef.current, ...patch };
      settingsRef.current = next;
      setSettings(next);
      const touched = patch.translateTo !== undefined || patch.translationMode !== undefined;
      if (touched && next.translateTo !== 'off') {
        await prepareIfNeeded(next.lang === 'auto' ? detectedLang : next.lang, next);
        // Người dùng đã đổi tiếp trong lúc chờ: lần đổi sau sẽ gửi cấu hình mới nhất.
        if (settingsRef.current !== next) return;
      } else {
        setLocalNotice(null);
      }
      await sendBackground({ target: 'background', type: 'UPDATE_SETTINGS', settings: next });
    },
    [detectedLang, settingsRef, setSettings, setLocalNotice, prepareIfNeeded],
  );

  const toggleSubtitles = useCallback(async (): Promise<void> => {
    if (tabMeta.tabId === null || busy) return;
    setBusy(true);
    setLocalNotice(null);
    try {
      const cur = settingsRef.current;
      if (!runningHere && cur.lang !== 'auto' && cur.translateTo !== 'off') {
        await prepareIfNeeded(cur.lang, cur);
      }
      setSnapshot(await requestToggle(tabMeta, runningHere, cur));
    } finally {
      setBusy(false);
    }
  }, [tabMeta, busy, runningHere, settingsRef, setSnapshot, setLocalNotice, prepareIfNeeded]);

  const downloadTranslationPack = useCallback(async (): Promise<void> => {
    const state = await prepareIfNeeded(detectedLang, settingsRef.current);
    if (state === 'ready') await sendBackground({ target: 'background', type: 'RETRY_TRANSLATION' });
  }, [detectedLang, settingsRef, prepareIfNeeded]);

  return { busy, updateSettings, toggleSubtitles, downloadTranslationPack };
}

export function usePopupSession(): PopupSessionState {
  const [tabMeta, setTabMeta] = useState<ActiveTabMeta>(EMPTY_TAB_META);
  const [settings, setSettings] = useState<TinySubSettings>(DEFAULT_SETTINGS);
  const [snapshot, setSnapshot] = useState<TabSessionSnapshot>(INITIAL_SNAPSHOT);
  const [preparingTranslation, setPreparingTranslation] = useState(false);
  const [localNotice, setLocalNotice] = useState<string | null>(null);
  const settingsRef = useRef<TinySubSettings>(DEFAULT_SETTINGS);

  useSessionSync({
    settingsRef,
    onHydrated: (meta, savedSettings, initialSnapshot) => {
      setTabMeta(meta);
      setSettings(savedSettings);
      setSnapshot(initialSnapshot);
    },
    onSnapshot: setSnapshot,
  });

  const runningHere = isRunningOnTab(snapshot, tabMeta.tabId);
  const displayStatus = resolveDisplayStatus(snapshot, runningHere);
  const actions = usePopupActions({
    tabMeta,
    runningHere,
    detectedLang: snapshot.detectedLang,
    settingsRef,
    setSettings,
    setSnapshot,
    setPreparingTranslation,
    setLocalNotice,
  });

  return {
    activeTabId: tabMeta.tabId,
    activeWindowId: tabMeta.windowId,
    settings,
    displayStatus,
    runningHere,
    detectedLang: snapshot.detectedLang,
    translationState: runningHere ? snapshot.translationState : 'off',
    preparingTranslation,
    localNotice,
    errorMessage: snapshot.errorMessage,
    ...actions,
  };
}
