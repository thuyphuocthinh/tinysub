import { describe, expect, it } from 'vitest';
import { extractCommittedChunks, mergeCommittedCue } from '../cue-builder';
import { splitLongLine } from '../line-splitter';
import { findNeighbours, listPracticeSpans, toPracticePlan } from '../practice';
import type { TinyAsrWord, TranscriptCue } from '../tinyasr.types';

function cue(id: string, startSec: number, extra: Partial<TranscriptCue> = {}): TranscriptCue {
  return { id, text: id, startSec, endSec: startSec + 3, seekable: true, bookmarked: false, createdAt: 0, ...extra };
}

/** Mỗi từ dài 1 giây, liền nhau. */
function words(text: string, startSec = 0): readonly TinyAsrWord[] {
  return text.split(' ').map((item, index) => ({ text: item, start: startSec + index, end: startSec + index + 1 }));
}

const LONG_LINE = 'we went to the old market, and then we came back home again.';

describe('domain/practice', () => {
  it('starts early, ends late, and leaves more silence than the line took to play', () => {
    const plan = toPracticePlan({ startSec: 10, endSec: 13 }, 1);
    expect(plan.fromSec).toBeCloseTo(9.6);
    expect(plan.toSec).toBeCloseTo(13.3);
    expect(plan.speakMs).toBe(4_940);
    const slow = toPracticePlan({ startSec: 10, endSec: 13 }, 0.75);
    expect(slow.speakMs).toBe(6_420);
    expect(toPracticePlan({ startSec: 0.1, endSec: 2 }, 1).fromSec).toBe(0);
  });

  it('moves through the lines shown, skipping the ones without a video position', () => {
    const list = [cue('a', 1), cue('b', 5, { seekable: false }), cue('c', 9), cue('d', 13)];
    const ids = (current: TranscriptCue) => {
      const { previous, next } = findNeighbours(list, current);
      return [previous?.id, next?.id];
    };
    expect(ids(cue('c', 9))).toEqual(['a', 'd']);
    expect(ids(cue('a', 1))).toEqual([undefined, 'c']);
    expect(ids(cue('d', 13))).toEqual(['c', undefined]);
    expect(ids(cue('gone', 10))).toEqual(['c', 'd']);
  });

  it('splits a long line at the comma nearest its middle and keeps every word', () => {
    const parts = splitLongLine(words(LONG_LINE, 20), 13);
    expect(parts.map((part) => part.text)).toEqual(['we went to the old market,', 'and then we came back home again.']);
    expect(parts.map((part) => part.from)).toEqual([0, 6 / 13]);
    expect(parts.at(-1)?.to).toBe(1);
  });

  it('splits at a pause, and leaves short or unbroken lines whole', () => {
    const paused = [...words('one two three four'), ...words('five six seven eight', 4.5)];
    expect(splitLongLine(paused, 8.5).map((part) => part.text)).toEqual(['one two three four', 'five six seven eight']);
    expect(splitLongLine(words('one two, three four'), 4)).toEqual([]);
    expect(splitLongLine(words('one two three four five six seven eight'), 8)).toEqual([]);
  });

  it('shares the time by length when words have no timing', () => {
    const tokens = ['あああああ、', 'いいいいい。'].map((text) => ({ text, join: true }));
    expect(splitLongLine(tokens, 8).map(({ from, to }) => [from, to])).toEqual([[0, 0.5], [0.5, 1]]);
  });

  it('keeps the parts with the saved line, and drops them once the line grows', () => {
    const [chunk] = extractCommittedChunks([{ type: 'commit', words: words(LONG_LINE) }], 'en', 13_000);
    expect(chunk?.parts).toHaveLength(2);
    const input = { text: LONG_LINE.replace('.', ''), startSec: 20, endSec: 33, seekable: true, createdAt: 1, parts: chunk?.parts };
    const [saved] = mergeCommittedCue([], input);
    if (!saved) throw new Error('line not saved');
    expect(listPracticeSpans(saved).map((span) => [span.startSec, span.endSec])).toEqual([[20, 26], [26, 33]]);
    const [grown] = mergeCommittedCue([saved], { ...input, text: 'today', startSec: 33.5, endSec: 34, parts: undefined });
    expect(grown?.text.endsWith('today')).toBe(true);
    expect(grown && listPracticeSpans(grown)).toHaveLength(1);
  });
});
