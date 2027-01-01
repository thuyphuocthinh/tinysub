import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { getMessages } from '../../domain/i18n';
import type { SessionErrorCode } from '../../domain/session-error';
import {
  DEFAULT_SETTINGS,
  isRunningStatus,
  type AppLocale,
  type DownloadProgress,
  type SubtitleSessionStatus,
  type TabSessionSnapshot,
  type TinyAsrLanguageCode,
  type TinySubSettings,
  type TranslationMode,
  type TranslationState,
  type TranslationTargetLanguage,
} from '../../domain/tinyasr.types';
import { canUseAiTranslation } from '../../engine/translator.service';
import {
  EMPTY_TAB_META,
  focusTab,
  INITIAL_SNAPSHOT,
  isFirstUse,
  isRunningOnTab,
  pushSettings,
  readSavedSettings,
  requestToggle,
  requestTranslationPack,
  resolveDisplayStatus,
  sendBackground,
  type ActiveTabMeta,
} from './popup-session-io';

const STATUS_POLL_INTERVAL_MS = 500;
const PREPARING_NOTICE_DELAY_MS = 400;

/** Người mới đổi giao diện sang tiếng của mình thì bản dịch mặc định cũng đổi theo. */
async function followLocale(
  current: TinySubSettings,
  locale: AppLocale | undefined,
): Promise<Partial<TinySubSettings>> {
  if (!locale || current.translateTo !== current.locale) return {};
  return (await isFirstUse()) ? { translateTo: locale } : {};
}

interface PreparePairParams {
  readonly source: TinyAsrLanguageCode | null;
  readonly target: TranslationTargetLanguage;
  readonly mode: TranslationMode;
  readonly locale: AppLocale;
  readonly onPreparing: (flag: boolean) => void;
  readonly onNotice: (text: string | null) => void;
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
    const state = await requestTranslationPack({ source, translateTo: target, translationMode: mode });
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
  readonly errorCode: SessionErrorCode | null;
  readonly download: DownloadProgress | null;
  /** Phụ đề đang chạy ở một tab khác tab đang mở Popup. */
  readonly runningElsewhere: boolean;
  readonly otherTabTitle: string;
  /** Chọn AI nhưng máy phải dùng bộ dịch thường. */
  readonly aiFallback: boolean;
  /** Máy và ngôn ngữ này có dùng được AI không; không thì chỉ mời chọn Nhanh. */
  readonly aiSupported: boolean;
  readonly busy: boolean;
  readonly updateSettings: (patch: Partial<TinySubSettings>) => Promise<void>;
  readonly toggleSubtitles: () => Promise<void>;
  readonly downloadTranslationPack: () => Promise<void>;
  readonly goToRunningTab: () => Promise<void>;
}

/** Không chờ gói dịch: phụ đề gốc hiện trước, bản dịch tự nối vào khi gói tải xong. */
function requestPack(
  settings: TinySubSettings,
  prepare: (source: TinyAsrLanguageCode, cfg: TinySubSettings) => Promise<TranslationState>,
): void {
  const { lang, translateTo, translationMode } = settings;
  if (translateTo === 'off') return;
  if (lang === 'auto') void requestTranslationPack({ source: null, translateTo, translationMode });
  else void prepare(lang, settings);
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
      const target = await followLocale(settingsRef.current, patch.locale);
      const next: TinySubSettings = { ...settingsRef.current, ...patch, ...target };
      settingsRef.current = next;
      setSettings(next);
      const touched = patch.translateTo !== undefined || patch.translationMode !== undefined;
      if (touched && next.translateTo !== 'off') {
        // Popup có thể bị đóng khi đang tải gói: lưu lựa chọn trước để không mất.
        if (patch.translateTo !== undefined) await pushSettings(next, null);
        await prepareIfNeeded(next.lang === 'auto' ? detectedLang : next.lang, next);
        // Người dùng đã đổi tiếp trong lúc chờ: lần đổi sau sẽ gửi cấu hình mới nhất.
        if (settingsRef.current !== next) return;
      } else {
        setLocalNotice(null);
      }
      await pushSettings(next, runningHere ? (patch.lang ?? null) : null);
    },
    [detectedLang, runningHere, settingsRef, setSettings, setLocalNotice, prepareIfNeeded],
  );

  const toggleSubtitles = useCallback(async (): Promise<void> => {
    if (tabMeta.tabId === null || busy) return;
    setBusy(true);
    setLocalNotice(null);
    try {
      const cur = settingsRef.current;
      if (!runningHere) requestPack(cur, prepareIfNeeded);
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

function useAiSupport(
  source: TinyAsrLanguageCode | null,
  target: TranslationTargetLanguage,
): boolean {
  const [supported, setSupported] = useState(true);
  useEffect(() => {
    if (target === 'off') return;
    let stale = false;
    void canUseAiTranslation(source, target).then((next) => {
      if (!stale) setSupported(next);
    });
    return () => {
      stale = true;
    };
  }, [source, target]);
  return supported;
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
  const goToRunningTab = useCallback(async (): Promise<void> => {
    if (snapshot.tabId !== null) await focusTab(snapshot.tabId);
  }, [snapshot.tabId]);
  const spokenLang = runningHere ? snapshot.detectedLang : null;
  const sourceLang = settings.lang === 'auto' ? spokenLang : settings.lang;
  const aiSupported = useAiSupport(sourceLang, settings.translateTo);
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
    errorCode: snapshot.errorCode,
    download: runningHere ? snapshot.download : null,
    runningElsewhere: !runningHere && snapshot.tabId !== null && isRunningStatus(snapshot.status),
    otherTabTitle: snapshot.tabTitle,
    aiFallback:
      runningHere && snapshot.translationState === 'ready' && snapshot.translationEngine !== 'nano',
    aiSupported,
    goToRunningTab,
    ...actions,
  };
}
