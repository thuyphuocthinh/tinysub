import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RuntimeMessage } from '../../domain/tinyasr.types';

const PAGE = { incognito: false, url: 'https://site.dev/a', title: 'Video A' };

describe('extension/session-controller', () => {
  const toOffscreen: RuntimeMessage[] = [];
  const toOverlay: { readonly tabId: number; readonly message: RuntimeMessage }[] = [];
  const openPopup = vi.fn(async () => undefined);
  const executeScript = vi.fn(async (): Promise<unknown[]> => []);
  let captureError: string | null = null;
  let windowState = 'normal';
  let controller: typeof import('../session-controller');

  const tab = (id: number) => ({ id, title: `Tab ${id}` }) as chrome.tabs.Tab;
  const toasts = () =>
    toOverlay.flatMap(({ message }) => (message.type === 'OVERLAY_TOAST' ? [message.message] : []));

  beforeEach(async () => {
    vi.resetModules();
    vi.clearAllMocks();
    toOffscreen.length = 0;
    toOverlay.length = 0;
    captureError = null;
    windowState = 'normal';
    const runtime = {
      lastError: undefined as { message: string } | undefined,
      getContexts: async () => [{}],
      getURL: (path: string) => path,
      sendMessage: async (message: RuntimeMessage) => {
        if (message.target === 'offscreen') toOffscreen.push(message);
      },
      ContextType: { OFFSCREEN_DOCUMENT: 'OFFSCREEN_DOCUMENT' },
    };
    const store = new Map<string, unknown>([['tinysub_settings', { locale: 'vi', lang: 'en' }]]);
    const area = {
      get: async (key: string) => ({ [key]: store.get(key) }),
      set: async (items: Record<string, unknown>) => Object.entries(items).forEach(([k, v]) => store.set(k, v)),
      remove: async () => undefined,
    };
    vi.stubGlobal('chrome', {
      runtime,
      action: { openPopup },
      scripting: { executeScript },
      storage: { local: area, session: area },
      tabs: {
        get: async () => ({ ...PAGE, active: true, windowId: 1 }),
        sendMessage: async (tabId: number, message: RuntimeMessage) => void toOverlay.push({ tabId, message }),
      },
      windows: { get: async () => ({ focused: true, state: windowState }) },
      tabCapture: {
        getMediaStreamId: (_options: unknown, done: (id?: string) => void) => {
          runtime.lastError = captureError === null ? undefined : { message: captureError };
          done(captureError === null ? 'stream' : undefined);
        },
      },
    });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    controller = await import('../session-controller');
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('turns subtitles on and off from the shortcut with saved settings', async () => {
    await controller.toggleTabSubtitles(tab(1));
    expect(controller.getSnapshot()).toMatchObject({ tabId: 1, tabTitle: 'Tab 1', lang: 'en', status: 'loading' });
    await controller.toggleTabSubtitles(tab(1));
    expect(controller.getSnapshot()).toMatchObject({ tabId: null, status: 'idle' });
    expect(toasts()).toEqual(['Đã bật phụ đề', 'Đã tắt phụ đề']);
  });

  it('ignores a second press while the first is still working', async () => {
    await Promise.all([controller.toggleTabSubtitles(tab(1)), controller.toggleTabSubtitles(tab(1))]);
    expect(controller.getSnapshot().status).toBe('loading');
  });

  it('opens the popup when the shortcut cannot start, without leaking browser text', async () => {
    captureError = 'Cannot capture a tab with an active stream.';
    await controller.toggleTabSubtitles(tab(1));
    expect(openPopup).toHaveBeenCalledTimes(1);
    expect(controller.getSnapshot()).toMatchObject({ status: 'error', errorCode: 'capture_failed' });
  });

  it('explains pages where subtitles are not allowed', async () => {
    executeScript.mockRejectedValueOnce(new Error('Cannot access chrome://'));
    const snapshot = await controller.startTabSubtitles({ tabId: 1 });
    expect(snapshot).toMatchObject({ status: 'error', errorCode: 'unsupported_page' });
  });

  it('moves subtitles to another tab and hides them on the old one', async () => {
    await controller.startTabSubtitles({ tabId: 1, title: 'Tab 1' });
    await controller.startTabSubtitles({ tabId: 2, title: 'Tab 2' });
    expect(controller.getSnapshot()).toMatchObject({ tabId: 2, tabTitle: 'Tab 2' });
    expect(toOverlay).toContainEqual({ tabId: 1, message: { target: 'overlay', type: 'OVERLAY_HIDE' } });
  });

  it('changes the language of a running session once, without restarting it', async () => {
    await controller.changeSessionLanguage('ja');
    await controller.startTabSubtitles({ tabId: 1 });
    await controller.changeSessionLanguage('ja');
    await controller.changeSessionLanguage('ja');
    expect(toOffscreen.map((message) => message.type)).toEqual(['OFFSCREEN_START', 'OFFSCREEN_SET_LANGUAGE']);
    expect(controller.getSnapshot()).toMatchObject({ lang: 'ja', detectedLang: 'ja' });
  });

  it('follows the title of the running tab only', async () => {
    await controller.startTabSubtitles({ tabId: 1, title: 'Tab 1' });
    await controller.handleTabUpdated(2, { title: 'Other' });
    await controller.handleTabUpdated(1, { title: 'Next video' });
    expect(controller.getSnapshot().tabTitle).toBe('Next video');
  });

  const needsPack = (detectedLang: 'en' | 'ja'): Extract<RuntimeMessage, { type: 'OFFSCREEN_STATUS' }> => ({
    target: 'background',
    type: 'OFFSCREEN_STATUS',
    tabId: 1,
    status: 'listening',
    detectedLang,
    translationState: 'needs_download',
  });

  it('says once on the video that the translation pack is missing, and reopens the popup', async () => {
    vi.useFakeTimers();
    await controller.startTabSubtitles({ tabId: 1, lang: 'auto', translateTo: 'vi' });
    await controller.handleOffscreenStatus(needsPack('ja'));
    await vi.advanceTimersByTimeAsync(3_000);
    expect(toasts().at(-1)).toContain('Chưa có gói dịch cho');
    expect(openPopup).toHaveBeenCalledTimes(1);
    await controller.handleOffscreenStatus(needsPack('ja'));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(openPopup).toHaveBeenCalledTimes(1);
  });

  it('stays quiet while the pack asked for at the start is still arriving', async () => {
    vi.useFakeTimers();
    await controller.startTabSubtitles({ tabId: 1, lang: 'auto', translateTo: 'vi' });
    await controller.handleOffscreenStatus(needsPack('en'));
    await vi.advanceTimersByTimeAsync(10_000);
    await controller.handleOffscreenStatus({ ...needsPack('en'), translationState: 'ready' });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(openPopup).not.toHaveBeenCalled();
    expect(toasts().join()).not.toContain('Chưa có gói dịch');
  });

  it('does not cover a fullscreen video with the popup', async () => {
    vi.useFakeTimers();
    windowState = 'fullscreen';
    await controller.startTabSubtitles({ tabId: 1, lang: 'auto', translateTo: 'vi' });
    await controller.handleOffscreenStatus(needsPack('ja'));
    await vi.advanceTimersByTimeAsync(3_000);
    expect(toasts().at(-1)).toContain('Chưa có gói dịch cho');
    expect(openPopup).not.toHaveBeenCalled();
  });

  it('hides the captions while a line is practised and shows them again afterwards', async () => {
    await controller.startTabSubtitles({ tabId: 1 });
    toOverlay.length = 0;
    await controller.handlePracticeChange(true);
    await controller.handlePracticeChange(false);
    expect(toOverlay.map(({ message }) => message.type)).toEqual(['OVERLAY_HIDE', 'OVERLAY_STATUS']);
    await controller.stopTabSubtitles();
    toOverlay.length = 0;
    await controller.handlePracticeChange(false);
    expect(toOverlay).toEqual([]);
  });
});
