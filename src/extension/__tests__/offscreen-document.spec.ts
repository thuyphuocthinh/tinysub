import { afterEach, describe, expect, it, vi } from 'vitest';
import { ensureOffscreenDocument } from '../tab-bridge';

describe('extension/tab-bridge offscreen document', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('creates one page when subtitles and a pack download start together', async () => {
    const contexts: unknown[] = [];
    const createDocument = vi.fn(async () => {
      if (contexts.length > 0) throw new Error('Only a single offscreen document may be created.');
      contexts.push({});
    });
    vi.stubGlobal('chrome', {
      runtime: {
        getContexts: async () => [...contexts],
        getURL: (path: string) => path,
        ContextType: { OFFSCREEN_DOCUMENT: 'OFFSCREEN_DOCUMENT' },
      },
      offscreen: { createDocument, Reason: { USER_MEDIA: 'USER_MEDIA', AUDIO_PLAYBACK: 'AUDIO_PLAYBACK' } },
    });
    await Promise.all([ensureOffscreenDocument(), ensureOffscreenDocument()]);
    await ensureOffscreenDocument();
    expect(createDocument).toHaveBeenCalledTimes(1);
  });
});
