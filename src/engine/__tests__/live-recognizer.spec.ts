import { describe, expect, it } from 'vitest';
import type { TinyAsrStreamEvent } from '../../domain/tinyasr.types';
import { LiveRecognizer } from '../live-recognizer';
import type { TinyAsrWasmBridge } from '../tinyasr-wasm.bridge';

const SECOND = 16_000;

/** Phiên giả: mỗi lần kết thúc thì chốt một từ nằm ở giây cuối cùng đã nghe. */
function createFakeBridge(text = 'です...', isSpeech = true) {
  const sessions: number[] = [];
  const clockSpeeds: (number | undefined)[] = [];
  let heard: number | null = null;
  const finishSession = (): TinyAsrStreamEvent[] => {
    if (heard === null) return [];
    const end = heard / SECOND;
    sessions.push(end);
    heard = null;
    return [{ type: 'commit', words: [{ text, start: end - 1, end }] }];
  };
  const bridge: Pick<TinyAsrWasmBridge, 'startSession' | 'pushSamples' | 'finishSession'> = {
    startSession: (_file, _lang, clockSpeed) => {
      clockSpeeds.push(clockSpeed);
      const flushed = finishSession();
      heard = 0;
      return flushed;
    },
    pushSamples: (samples) => {
      heard = (heard ?? 0) + samples.length;
      return isSpeech ? [{ type: 'partial', open: [{ text }], tail: [] }] : [];
    },
    finishSession,
  };
  return { bridge: bridge as TinyAsrWasmBridge, sessions, clockSpeeds };
}

function hearSpeech(recognizer: LiveRecognizer, seconds: number): TinyAsrStreamEvent[] {
  const chunk = new Float32Array(SECOND / 25).fill(0.3);
  return Array.from({ length: seconds * 25 }).flatMap(() => [...recognizer.push(chunk)]);
}

describe('engine/LiveRecognizer', () => {
  it('slows decoding down only where speech is split', () => {
    const { bridge, clockSpeeds } = createFakeBridge();
    const recognizer = new LiveRecognizer(bridge);
    recognizer.start('ja.tzf', 'ja');
    recognizer.start('vi.tzf', 'vi');
    expect(clockSpeeds).toEqual([3, undefined]);
  });

  it('splits long Japanese speech and keeps one continuous timeline', () => {
    const { bridge, sessions } = createFakeBridge();
    const recognizer = new LiveRecognizer(bridge);
    recognizer.start('ja.tzf', 'ja');
    const events = [...hearSpeech(recognizer, 15), ...recognizer.finish()];
    const words = events.flatMap((event) => (event.type === 'commit' ? event.words : []));

    expect(sessions).toHaveLength(2);
    expect(words.map((word) => word.end)).toEqual([expect.closeTo(11, 1), expect.closeTo(15, 1)]);
  });

  it('drops the cut-off mark only where TinySub itself made the cut', () => {
    const recognizer = new LiveRecognizer(createFakeBridge().bridge);
    recognizer.start('ja.tzf', 'ja');
    const events = [...hearSpeech(recognizer, 15), ...recognizer.finish()];
    const texts = events.flatMap((event) => (event.type === 'commit' ? event.words.map((word) => word.text) : []));
    expect(texts).toEqual(['です', 'です...']);
  });

  it('leaves other languages in one untouched session', () => {
    const { bridge, sessions } = createFakeBridge();
    const recognizer = new LiveRecognizer(bridge);
    recognizer.start('vi.tzf', 'vi');
    hearSpeech(recognizer, 30);
    recognizer.finish();
    expect(sessions).toEqual([30]);
  });

  it('does not reopen sessions while nothing has been said', () => {
    const { bridge, sessions } = createFakeBridge('です...', false);
    const recognizer = new LiveRecognizer(bridge);
    recognizer.start('ja.tzf', 'ja');
    hearSpeech(recognizer, 60);
    expect(sessions).toEqual([]);
  });

  it('ignores audio while nothing is being recognised', () => {
    const recognizer = new LiveRecognizer(createFakeBridge().bridge);
    expect(recognizer.push(new Float32Array(SECOND))).toEqual([]);
    expect(recognizer.finish()).toEqual([]);
  });
});
