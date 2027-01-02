import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RuntimeMessage } from '../../domain/tinyasr.types';

type Listener = (
  message: RuntimeMessage,
  sender: unknown,
  sendResponse: (value: unknown) => void,
) => boolean;

describe('extension/background overlay status', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('does not wipe visible subtitles when only the translation mode changes', async () => {
    const listeners: Listener[] = [];
    const toOverlay: RuntimeMessage[] = [];
    const sendToTab = async (_: number, message: RuntimeMessage) => toOverlay.push(message);
    const event = { addListener: vi.fn() };
    const area = { get: vi.fn(async () => ({})), set: vi.fn(async () => undefined) };
    vi.stubGlobal('chrome', {
      runtime: {
        onMessage: { addListener: (listener: Listener) => listeners.push(listener) },
        onConnect: event,
        getContexts: async () => [{}],
        getURL: (path: string) => path,
        sendMessage: async () => ({ ok: true }),
        ContextType: { OFFSCREEN_DOCUMENT: 'OFFSCREEN_DOCUMENT' },
      },
      tabCapture: {
        getMediaStreamId: (_options: unknown, done: (id: string) => void) => done('stream'),
      },
      scripting: { executeScript: async () => [] },
      storage: { local: area, session: area },
      tabs: {
        get: async () => ({ title: 'Video', url: 'https://site.dev/a', incognito: false }),
        sendMessage: sendToTab,
        onRemoved: event,
        onUpdated: event,
      },
      commands: { onCommand: event },
    });
    await import('../background');
    const send = (message: RuntimeMessage) =>
      new Promise((resolve) => listeners.forEach((listener) => listener(message, {}, resolve)));
    const detecting: RuntimeMessage = {
      target: 'background',
      type: 'OFFSCREEN_STATUS',
      tabId: 7,
      status: 'detecting',
      detectedLang: null,
    };
    const listening = (translationState: 'downloading' | 'ready'): RuntimeMessage => ({
      target: 'background',
      type: 'OFFSCREEN_STATUS',
      tabId: 7,
      status: 'listening',
      detectedLang: 'en',
      translationState,
    });

    await send({ target: 'background', type: 'START_TAB_SUBTITLES', tabId: 7, lang: 'auto' });
    await send(detecting);
    expect(await send({ target: 'background', type: 'GET_STATUS' })).toMatchObject({ status: 'detecting' });
    for (const state of ['downloading', 'ready', 'downloading', 'ready'] as const) {
      await send(listening(state));
    }
    const statuses = toOverlay.flatMap((message) =>
      message.type === 'OVERLAY_STATUS' ? [message.status] : [],
    );
    expect(statuses).toEqual(['loading', 'detecting', 'listening']);
    expect(await send({ target: 'background', type: 'GET_STATUS' })).toMatchObject({
      translationState: 'ready',
    });
  });
});
