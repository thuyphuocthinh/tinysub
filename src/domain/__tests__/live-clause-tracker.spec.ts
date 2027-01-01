import { describe, expect, it } from 'vitest';
import { LiveClauseTracker, type SentenceDraft } from '../live-clause-tracker';
import type { TinyAsrStreamEvent, TinyAsrWord } from '../tinyasr.types';
import {
  applyStreamEvents,
  EMPTY_LIVE_TRANSCRIPT,
  type LiveTranscriptState,
} from '../transcript.store';

function toWords(text: string): TinyAsrWord[] {
  return text.split(' ').map((word) => ({ text: word }));
}

function partial(text: string): TinyAsrStreamEvent {
  return { type: 'partial', open: toWords(text), tail: [] };
}

function commit(text: string): TinyAsrStreamEvent {
  return { type: 'commit', words: toWords(text) };
}

class StreamHarness {
  readonly tracker = new LiveClauseTracker();
  readonly drafts: SentenceDraft[] = [];
  state: LiveTranscriptState = EMPTY_LIVE_TRANSCRIPT;

  feed(...events: TinyAsrStreamEvent[]): readonly SentenceDraft[] {
    this.state = applyStreamEvents(this.state, events);
    const drafts = this.tracker.consume(this.state);
    this.drafts.push(...drafts);
    return drafts;
  }

  /** Nói từng từ một rồi chốt câu, trong cùng lô sự kiện đã có từ đầu tiên của câu sau. */
  speak(sentence: string, nextWord: string): void {
    const words = sentence.split(' ');
    words.forEach((_, index) => this.feed(partial(words.slice(0, index + 1).join(' '))));
    this.feed(commit(sentence), partial(nextWord));
  }
}

describe('domain/live-clause-tracker (whole-sentence drafts)', () => {
  it('always translates from the sentence start and never emits a lone first word after a commit', () => {
    const stream = new StreamHarness();
    stream.speak("This isn't to say you can't break a habit, rather by understanding its basis.", 'The');
    stream.speak('The brain does not care which one you pick.', 'So');

    const first = stream.drafts.filter((draft) => draft.id === 0);
    const second = stream.drafts.filter((draft) => draft.id === 1);
    expect(first.every((draft) => draft.text.startsWith("This isn't to say you"))).toBe(true);
    expect(first.at(-1)).toEqual({
      id: 0,
      text: "This isn't to say you can't break a habit, rather by understanding its basis.",
      complete: true,
    });
    expect(second.every((draft) => draft.text.startsWith('The brain does not care'))).toBe(true);
    expect(second.at(-1)?.complete).toBe(true);
    expect(stream.drafts.some((draft) => draft.text === 'The' || draft.text === 'So')).toBe(false);
    expect(first.length).toBeLessThanOrEqual(4);
  });

  it('keeps context across a trailing-off commit and drops the ellipsis from the source', () => {
    const stream = new StreamHarness();
    stream.speak('rather by understanding the basis of habit...', 'we');
    stream.speak('we can replace the old routine.', 'Now');
    expect(stream.drafts.at(-1)).toEqual({
      id: 0,
      text: 'rather by understanding the basis of habit we can replace the old routine.',
      complete: true,
    });

    const dots = new StreamHarness();
    expect(dots.feed(commit('...'))).toEqual([]);
    expect(dots.tracker.consume(dots.state, true)).toEqual([]);
  });

  it('splits overlong speech without leaving a context-free leftover', () => {
    const stream = new StreamHarness();
    const words = Array.from({ length: 60 }, (_, index) => `word${index}`);
    words.forEach((_, index) => stream.feed(partial(words.slice(0, index + 1).join(' '))));

    const ids = new Set(stream.drafts.map((draft) => draft.id));
    expect(ids.size).toBeGreaterThan(1);
    for (const draft of stream.drafts) {
      expect(draft.text.length).toBeLessThanOrEqual(240);
      expect(draft.text.split(' ').length).toBeGreaterThanOrEqual(5);
    }
  });

  it('translates a long Korean sentence whole instead of cutting it in the middle', () => {
    const stream = new StreamHarness();
    stream.tracker.setLanguage('ko');
    const sentence =
      '다리 밑 수직 간격은 15미터이며 공사는 2011년 8월에 마무리되었으며 해당 다리의 통행금지는 2017년 3월까지이다.';
    stream.speak(sentence, '그리고');
    expect(new Set(stream.drafts.map((draft) => draft.id))).toEqual(new Set([0]));
    expect(stream.drafts.at(-1)).toEqual({ id: 0, text: sentence, complete: true });
  });

  it('re-emits a punctuation-only change just once, when the sentence is finished', () => {
    const stream = new StreamHarness();
    expect(stream.feed(partial('Mr. Sato'))).toEqual([]);
    expect(stream.feed(partial('Mr. Sato asked every engineer'))).toHaveLength(1);
    expect(stream.feed(partial('Mr. Sato asked, every engineer'))).toEqual([]);
    expect(stream.feed(commit('Mr. Sato asked every engineer.'))).toEqual([
      { id: 0, text: 'Mr. Sato asked every engineer.', complete: true },
    ]);
    expect(stream.feed(partial('Then'))).toEqual([]);
  });

  it('does not translate a lone word on silence unless it is a full reply', () => {
    const stream = new StreamHarness();
    stream.feed(partial('But'));
    expect(stream.tracker.consume(stream.state, true)).toEqual([]);
    stream.feed(partial('But then'));
    expect(stream.tracker.consume(stream.state, true)).toHaveLength(1);

    const reply = new StreamHarness();
    reply.state = applyStreamEvents(EMPTY_LIVE_TRANSCRIPT, [commit('Yes.')]);
    expect(reply.tracker.consume(reply.state, true).map((draft) => draft.text)).toEqual(['Yes.']);
  });

  it('flushes a short unfinished sentence on silence, then keeps extending the same sentence', () => {
    const stream = new StreamHarness();
    stream.tracker.setLanguage('ja');
    expect(stream.feed(partial('前回お出しした'))).toEqual([]);
    expect(stream.tracker.consume(stream.state, true)).toEqual([
      { id: 0, text: '前回お出しした', complete: false },
    ]);
    expect(stream.tracker.consume(stream.state, true)).toEqual([]);
    expect(stream.feed(commit('前回お出しした間取りは、キッチンの動線が良いです。'))).toEqual([
      { id: 0, text: '前回お出しした間取りは、キッチンの動線が良いです。', complete: true },
    ]);
  });

  it('starts at the current sentence when enabled mid-video and survives a replace event', () => {
    const stream = new StreamHarness();
    stream.state = applyStreamEvents(EMPTY_LIVE_TRANSCRIPT, [
      commit('This old sentence is done. Another old one is done.'),
      partial('We are now'),
    ]);
    expect(stream.tracker.syncToLatest(stream.state)?.text).toBe('We are now');
    expect(stream.feed(partial('We are now talking about habits.')).at(-1)?.text).toBe(
      'We are now talking about habits.',
    );

    stream.feed({ type: 'replace', words: toWords('Totally rewritten history was here.') });
    const next = stream.feed(partial('A brand new sentence follows it.'));
    expect(next.map((draft) => draft.text)).toEqual(['A brand new sentence follows it.']);
  });

  it('reports a very short sentence as finished once it is committed, then joins it with the next', () => {
    const stream = new StreamHarness();
    expect(stream.feed(partial('Very good.')).at(-1)?.complete).toBe(false);
    expect(stream.feed(commit('Very good.'))).toEqual([{ id: 0, text: 'Very good.', complete: true }]);
    expect(stream.feed(partial('Now stand'))).toEqual([]);
    expect(stream.feed(commit('Now stand up.'))).toEqual([
      { id: 0, text: 'Very good. Now stand up.', complete: true },
    ]);
  });
});
