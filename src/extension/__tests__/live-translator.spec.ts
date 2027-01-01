import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyStreamEvents,
  EMPTY_LIVE_TRANSCRIPT,
  type LiveTranscriptState,
} from '../../domain/transcript.store';
import { LiveSubtitleTranslator } from '../live-translator';

function committed(text: string): LiveTranscriptState {
  const words = text.split(' ').map((word) => ({ text: word }));
  return applyStreamEvents(EMPTY_LIVE_TRANSCRIPT, [{ type: 'commit', words }]);
}

describe('extension/live-translator', () => {
  let translate: (input: string) => Promise<string>;

  beforeEach(() => {
    vi.useFakeTimers();
    translate = async (input) => `VI:${input}`;
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('Translator', {
      availability: async () => 'available',
      create: async () => ({ translate: (input: string) => translate(input) }),
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('shows every finished sentence in order and long enough to read, even with slow translation', async () => {
    const translator = new LiveSubtitleTranslator();
    const lines: string[] = [];
    await translator.configure('en', 'vi', 'fast');
    translate = (input) =>
      new Promise((resolve) => setTimeout(() => resolve(`VI:${input}`), 500));

    const one = 'The first sentence is here.';
    const two = 'The second sentence is here.';
    const three = 'The third sentence is here.';
    const onLine = (line: string) => lines.push(line);
    translator.processTranscript(committed(one), onLine);
    translator.processTranscript(committed(`${one} ${two}`), onLine);
    translator.processTranscript(committed(`${one} ${two} ${three}`), onLine);
    await vi.advanceTimersByTimeAsync(1_400);
    expect(lines).toEqual([`VI:${one}`]);
    await vi.advanceTimersByTimeAsync(2_600);
    expect(lines).toEqual([`VI:${one}`, `VI:${two}`, `VI:${three}`]);
  });

  it('stops a waiting sentence from appearing after translation is turned off', async () => {
    const translator = new LiveSubtitleTranslator();
    const lines: string[] = [];
    const onLine = (line: string) => lines.push(line);
    await translator.configure('en', 'vi', 'fast');
    const one = 'The first sentence is here.';
    translator.processTranscript(committed(one), onLine);
    await vi.advanceTimersByTimeAsync(10);
    translator.processTranscript(committed(`${one} The second sentence is here.`), onLine);
    await vi.advanceTimersByTimeAsync(10);
    translator.dispose();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(lines).toEqual([`VI:${one}`]);

  });

  it('keeps the shown line while switching Fast/AI and clears it when the target changes', async () => {
    const translator = new LiveSubtitleTranslator();
    const text = 'The first sentence is here.';
    await translator.configure('en', 'vi', 'fast');
    expect(translator.isConfiguredFor('vi', 'fast')).toBe(true);
    expect(translator.isConfiguredFor('vi', 'ai')).toBe(false);
    translator.processTranscript(committed(text), () => undefined);
    await vi.advanceTimersByTimeAsync(10);
    expect(translator.getLatestSource()).toBe(text);

    const switching = translator.configure('en', 'vi', 'ai');
    expect(translator.getLatestTranslation()).toBe(`VI:${text}`);
    await switching;
    expect(translator.getLatestTranslation()).toBe(`VI:${text}`);

    await translator.configure('en', 'ja', 'ai');
    expect(translator.getLatestTranslation()).toBe('');
    translator.dispose();
    expect(translator.isConfiguredFor('ja', 'ai')).toBe(false);
  });

  it('keeps the current line on "..." output and flushes short speech despite duplicate events', async () => {
    const translator = new LiveSubtitleTranslator();
    const lines: string[] = [];
    const onLine = (line: string) => lines.push(line);
    await translator.configure('en', 'vi', 'fast');
    const first = 'The first sentence is here.';
    translator.processTranscript(committed(first), onLine);
    await vi.advanceTimersByTimeAsync(10);

    translate = async () => '...';
    translator.processTranscript(committed(`${first} The second sentence is here.`), onLine);
    await vi.advanceTimersByTimeAsync(10);
    expect(translator.getLatestTranslation()).toBe(`VI:${first}`);

    translate = async (input) => `VI:${input}`;
    const paused = committed(`${first} The second sentence is here. Oh really`);
    for (let elapsed = 0; elapsed < 2_500; elapsed += 100) {
      translator.processTranscript(paused, onLine);
      await vi.advanceTimersByTimeAsync(100);
    }
    expect(lines).toEqual([`VI:${first}`, 'VI:Oh really']);
  });

  it('replaces the previous line with a very short sentence without waiting for a pause', async () => {
    const translator = new LiveSubtitleTranslator();
    const lines: string[] = [];
    const onLine = (line: string) => lines.push(line);
    await translator.configure('en', 'vi', 'fast');
    const first = 'The first sentence is here.';
    translator.processTranscript(committed(first), onLine);
    await vi.advanceTimersByTimeAsync(5_000);

    translator.processTranscript(committed(`${first} Very good.`), onLine);
    await vi.advanceTimersByTimeAsync(10);
    expect(lines).toEqual([`VI:${first}`, 'VI:Very good.']);
  });
});
