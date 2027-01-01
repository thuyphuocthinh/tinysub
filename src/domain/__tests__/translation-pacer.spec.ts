import { describe, expect, it } from 'vitest';
import { TranslationPacer, type TranslatedSentence } from '../translation-pacer';

function draft(id: number, source: string, line: string): TranslatedSentence {
  return { id, source, line, settled: false };
}

function done(id: number, source: string, line: string): TranslatedSentence {
  return { id, source, line, settled: true };
}

const LONG_LINE = 'Não không quan tâm bạn chọn cái nào.';

describe('domain/translation-pacer', () => {
  it('hides the unsure end of a draft and only extends words already on screen', () => {
    const pacer = new TranslationPacer();
    pacer.offer(draft(0, 'the brain does', 'Bộ não'));
    expect(pacer.advance(0).line).toBeNull();

    pacer.offer(draft(0, 'the brain does not care', 'Bộ não không quan tâm đến'));
    expect(pacer.advance(500).line).toBe('Bộ não không quan');
    pacer.offer(draft(0, 'the brain does not care which', 'Não không quan tâm cái nào cả'));
    expect(pacer.advance(1_000).line).toBeNull();
  });

  it('rewrites shown words once two drafts in a row agree, and at the end of the sentence', () => {
    const pacer = new TranslationPacer();
    pacer.offer(draft(0, 'the brain does not care', 'Bộ não không quan tâm đến'));
    pacer.advance(0);
    pacer.offer(draft(0, 'the brain does not care which', 'Não không quan tâm cái nào'));
    expect(pacer.advance(500).line).toBeNull();
    pacer.offer(draft(0, 'the brain does not care which one', 'Não không quan tâm cái nào bạn chọn'));
    expect(pacer.advance(1_000).line).toBe('Não không quan tâm cái nào');
    pacer.offer(done(0, 'The brain does not care which one you pick.', LONG_LINE));
    expect(pacer.advance(1_500).line).toBe(LONG_LINE);
  });

  it('keeps a finished sentence long enough to read before the next one replaces it', () => {
    const pacer = new TranslationPacer();
    pacer.offer(done(0, 'The brain does not care.', LONG_LINE));
    pacer.advance(0);
    pacer.offer(done(1, 'So try again.', 'Hãy thử lại.'));
    expect(pacer.advance(100)).toEqual({ line: null, waitMs: 1_400 });
    expect(pacer.advance(1_500)).toEqual({ line: 'Hãy thử lại.', waitMs: null });
  });

  it('shows the held-back end of a sentence before moving on to the next one', () => {
    const pacer = new TranslationPacer();
    pacer.offer(draft(0, 'its jaw has seventy teeth', 'Hàm của nó có bảy mươi răng'));
    expect(pacer.advance(0).line).toBe('Hàm của nó có bảy');
    pacer.offer(done(1, 'In other words, run.', 'Nói cách khác, hãy chạy.'));
    const step = pacer.advance(2_000);
    expect(step.line).toBe('Hàm của nó có bảy mươi răng');
    expect(pacer.advance(2_000 + (step.waitMs ?? 0)).line).toBe('Nói cách khác, hãy chạy.');
  });

  it('reveals the whole line when the speaker pauses', () => {
    const pacer = new TranslationPacer();
    pacer.offer(draft(0, 'its jaw has seventy teeth', 'Hàm của nó có bảy mươi răng'));
    pacer.advance(0);
    pacer.settle();
    expect(pacer.advance(1_200).line).toBe('Hàm của nó có bảy mươi răng');
  });

  it('keeps following a sentence that the recogniser merges back into an earlier one', () => {
    const pacer = new TranslationPacer();
    pacer.offer(done(6, 'War axes are a good item.', 'Rìu chiến là món đồ tốt.'));
    pacer.advance(0);
    pacer.offer(done(7, 'Endless battle gives you lifesteal.', 'Trận chiến cho bạn hút máu.'));
    pacer.advance(2_000);
    const merged = 'Endless battle gives you lifesteal, what lets you recover?';
    pacer.offer(done(6, merged, 'Trận chiến cho bạn hút máu, điều gì giúp bạn hồi phục?'));
    expect(pacer.advance(2_100).line).toBe('Trận chiến cho bạn hút máu, điều gì giúp bạn hồi phục?');
  });

  it('keeps a waiting sentence, with its reading time, when a later one is merged back', () => {
    const pacer = new TranslationPacer();
    pacer.offer(done(5, 'Here are a few examples.', 'Đây là vài ví dụ.'));
    pacer.advance(0);
    pacer.offer(done(6, 'War axes are a good item.', 'Rìu chiến là món đồ tốt.'));
    pacer.offer(draft(7, 'Endless battle gives you', 'Trận chiến bất tận cho bạn'));
    pacer.offer(done(6, 'Endless battle gives you lifesteal.', 'Trận chiến cho bạn hút máu.'));
    expect(pacer.advance(1_500)).toMatchObject({ line: 'Rìu chiến là món đồ tốt.' });
    expect(pacer.advance(1_600).line).toBeNull();
    expect(pacer.advance(3_000).line).toBe('Trận chiến cho bạn hút máu.');
  });

  it('never falls more than three sentences behind fast speech', () => {
    const pacer = new TranslationPacer();
    for (let id = 0; id < 8; id++) pacer.offer(done(id, `source ${id}`, `Câu dịch số ${id}`));
    const lines: string[] = [];
    for (let now = 0; now < 10_000; now += 100) {
      const { line } = pacer.advance(now);
      if (line) lines.push(line);
    }
    expect(lines).toEqual(['Câu dịch số 5', 'Câu dịch số 6', 'Câu dịch số 7']);
  });

  it('counts characters for languages written without spaces and ignores empty output', () => {
    const pacer = new TranslationPacer();
    pacer.offer(draft(0, 'the brain does not care', '脳はどれを選ぶか気にし'));
    expect(pacer.advance(0).line).toBe('脳はどれを選ぶ');
    pacer.offer(done(1, 'So try again.', '...'));
    expect(pacer.advance(5_000).line).toBeNull();
  });
});
