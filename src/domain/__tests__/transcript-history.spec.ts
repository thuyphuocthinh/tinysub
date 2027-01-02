import { describe, expect, it } from 'vitest';
import { exportToSrt } from '../subtitle-exporter';
import {
  EMPTY_SESSION_TRANSCRIPT,
  type SessionTranscriptRecord,
  type TranscriptCue,
} from '../tinyasr.types';
import {
  MAX_HISTORY_SESSIONS,
  beginSession,
  getElapsedOffsetSec,
  isAlreadyHeard,
  normalizeRecord,
  replaceReplayedCues,
  toVideoKey,
  toVideoUrl,
  upsertHistory,
} from '../transcript-history';

function cue(id: string, startSec: number, text: string, extra?: Partial<TranscriptCue>): TranscriptCue {
  const base = { id, text, startSec, endSec: startSec + 4, seekable: true, bookmarked: false };
  return { ...base, createdAt: 0, ...extra };
}

function record(id: string, extra?: Partial<SessionTranscriptRecord>): SessionTranscriptRecord {
  return {
    ...EMPTY_SESSION_TRANSCRIPT,
    id,
    videoKey: `video-${id}`,
    cues: [cue(`${id}-1`, 0, 'hello there')],
    ...extra,
  };
}

const INCOMING = { tabId: 3, lang: 'en', title: 'New', isPrivate: false, now: 99 } as const;

describe('domain/transcript-history', () => {
  it('repairs lines that an older version saved under one id', () => {
    const saved = record('a', { cues: [cue('x', 0, 'one'), cue('x', 5, 'two'), cue('y', 9, 'three')] });
    const ids = normalizeRecord(saved).cues.map((item) => item.id);
    expect(ids).toEqual(['x', 'x-2', 'y']);
  });

  it('recognises the same video regardless of start time or playlist', () => {
    const plain = toVideoKey('https://www.youtube.com/watch?v=abc');
    expect(toVideoKey('https://www.youtube.com/watch?v=abc&t=90s')).toBe(plain);
    expect(toVideoKey('https://www.youtube.com/watch?v=abc&list=PL1&index=2')).toBe(plain);
    expect(toVideoKey('https://www.youtube.com/watch?v=other')).not.toBe(plain);
    expect(toVideoKey('https://site.dev/learn?index=1')).not.toBe(toVideoKey('https://site.dev/learn?index=2'));
    expect(toVideoKey('https://site.dev/#/lesson-1')).not.toBe(toVideoKey('https://site.dev/#/lesson-2'));
    expect(toVideoKey('https://site.dev/a#comments')).toBe(toVideoKey('https://site.dev/a'));
    expect(toVideoKey('chrome://extensions')).toBeNull();
    expect(toVideoKey(undefined)).toBeNull();
  });

  it('continues the session of the same video, from memory or from disk', () => {
    const current = record('a');
    const same = beginSession(current, [], { ...INCOMING, videoKey: 'video-a' });
    expect(same.record).toMatchObject({ id: 'a', tabId: 3, cues: current.cues });
    const afterRestart = beginSession(EMPTY_SESSION_TRANSCRIPT, [current], { ...INCOMING, videoKey: 'video-a' });
    expect(afterRestart.record).toMatchObject({ id: 'a', cues: current.cues });
  });

  it('archives the old session when another video starts', () => {
    const next = beginSession(record('a'), [], { ...INCOMING, videoKey: 'video-b' });
    expect(next.record).toMatchObject({ title: 'New', videoKey: 'video-b', cues: [] });
    expect(next.history.map((item) => item.id)).toEqual(['a']);
  });

  it('does not merge sessions whose page address is unknown', () => {
    const next = beginSession(record('a', { videoKey: null }), [], { ...INCOMING, videoKey: null });
    expect(next.record.cues).toEqual([]);
    expect(next.history).toHaveLength(1);
  });

  it('never archives a private session or mixes it with a normal one', () => {
    const hidden = record('p', { isPrivate: true });
    const next = beginSession(hidden, [], { ...INCOMING, videoKey: 'video-p' });
    expect(next.history).toEqual([]);
    expect(next.record.cues).toEqual([]);
    const reverse = beginSession(EMPTY_SESSION_TRANSCRIPT, [record('a')], {
      ...INCOMING,
      videoKey: 'video-a',
      isPrivate: true,
    });
    expect(reverse.record.cues).toEqual([]);
  });

  it('drops the oldest unpinned session beyond the limit', () => {
    const pinned = record('old-pinned', { cues: [cue('x', 0, 'keep', { bookmarked: true })] });
    let history: readonly SessionTranscriptRecord[] = [pinned];
    for (let i = 0; i <= MAX_HISTORY_SESSIONS; i += 1) history = upsertHistory(history, record(`s${i}`));
    const ids = history.map((item) => item.id);
    expect(ids).toHaveLength(MAX_HISTORY_SESSIONS);
    expect(ids[0]).toBe(`s${MAX_HISTORY_SESSIONS}`);
    expect(ids).toContain('old-pinned');
    expect(ids).not.toContain('s0');
  });

  it('replaces a replayed line and keeps its pin', () => {
    const cues = [
      cue('1', 0, 'We tend to repeat habits', { bookmarked: true }),
      cue('2', 4, 'because they feel easy'),
      cue('3', 0.5, 'we tend to repeat the habits'),
    ];
    const result = replaceReplayedCues(cues);
    expect(result.map((item) => item.id)).toEqual(['2', '3']);
    expect(result.at(-1)?.bookmarked).toBe(true);
  });

  it('keeps a long line when only part of it is played again', () => {
    const long = cue('1', 1, 'However slow channels mean styles in the West could lag', { endSec: 9 });
    const other = cue('2', 11, 'something else');
    const part = cue('3', 4.5, 'styles in the West could lag', { endSec: 9 });
    expect(replaceReplayedCues([long, other, part]).map((item) => item.id)).toEqual(['1', '2']);
  });

  it('knows a passage was heard before, however it is split the second time', () => {
    const heard = [cue('1', 0, 'We tend to repeat habits'), cue('2', 4, 'because they feel easy')];
    const again = (startSec: number, endSec: number, text: string, seekable = true) =>
      isAlreadyHeard(heard, { startSec, endSec, text, seekable });
    expect(again(0.3, 7.8, 'we tend to repeat habits because they feel easy')).toBe(true);
    expect(again(2, 6, 'repeat habits because they')).toBe(true);
    expect(again(0, 4, 'Buy one get one free today')).toBe(false);
    expect(again(6, 14, 'feel easy but changing them takes a plan')).toBe(false);
    expect(again(0, 4, 'We tend to repeat habits', false)).toBe(false);
  });

  it('keeps a line when an advert covers the same seconds with other words', () => {
    const cues = [cue('1', 0, 'We tend to repeat habits'), cue('ad', 0, 'Buy one get one free today')];
    expect(replaceReplayedCues(cues)).toBe(cues);
  });

  it('exports replayed lines in video order', () => {
    const srt = exportToSrt([cue('2', 10, 'second'), cue('1', 0, 'first')]);
    expect(srt.indexOf('first')).toBeLessThan(srt.indexOf('second'));
  });

  it('continues the clock for sources that cannot seek', () => {
    const live = record('l', { cues: [cue('1', 30, 'radio', { seekable: false })] });
    expect(getElapsedOffsetSec(live)).toBe(34);
    expect(getElapsedOffsetSec(record('v'))).toBe(0);
  });

  it('reads records saved by older versions', () => {
    const old = normalizeRecord({ tabId: 1, lang: 'en', title: 'T', cues: [] });
    expect(old).toMatchObject({ title: 'T', videoKey: null, isPrivate: false });
    expect(normalizeRecord('broken')).toEqual(EMPTY_SESSION_TRANSCRIPT);
  });

  it('rebuilds an address that leads back to the same video', () => {
    for (const url of ['https://www.youtube.com/watch?v=abc123', 'https://phim.dev/tap-2?id=7', 'https://app.dev/#/bai-2']) {
      const key = toVideoKey(url);
      expect(toVideoUrl(key)).toBe(url);
      expect(toVideoKey(toVideoUrl(key) ?? undefined)).toBe(key);
    }
    expect(toVideoUrl(toVideoKey('http://localhost:8080/v'))).toBe('http://localhost:8080/v');
    expect(toVideoUrl(null)).toBeNull();
    expect(toVideoUrl('')).toBeNull();
  });
});
