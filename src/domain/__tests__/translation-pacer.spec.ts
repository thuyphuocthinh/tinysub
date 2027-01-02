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

  it('gives way to the next sentence after at most 0.8 seconds', () => {
    const pacer = new TranslationPacer();
    pacer.offer(done(0, 'The brain does not care.', LONG_LINE));
    pacer.advance(0);
    pacer.offer(done(1, 'So try again.', 'Hãy thử lại.'));
    expect(pacer.advance(100)).toEqual({ line: null, waitMs: 700 });
    expect(pacer.advance(800)).toEqual({ line: 'Hãy thử lại.', waitMs: null });
  });

  it('keeps a page of the same sentence longer than a finished sentence', () => {
    const first =
      'Vì ô nhiễm ánh sáng thời hoàng kim của chúng không phải là vấn đề như ngày nay, chúng thường nằm ở các thành phố,';
    const second = 'dễ tiếp cận hơn những nơi được xây dựng trong thời hiện đại.';
    const pacer = new TranslationPacer();
    pacer.offer(done(0, 'As light pollution was not a problem, easier to reach.', `${first} ${second}`));
    expect(pacer.advance(0)).toEqual({ line: first, waitMs: 1_500 });
    expect(pacer.advance(1_500).line).toBe(second);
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
    expect(pacer.advance(800)).toMatchObject({ line: 'Rìu chiến là món đồ tốt.' });
    expect(pacer.advance(900).line).toBeNull();
    expect(pacer.advance(3_000).line).toBe('Trận chiến cho bạn hút máu.');
  });

  it('never falls more than four captions behind fast speech', () => {
    const pacer = new TranslationPacer();
    for (let id = 0; id < 8; id++) pacer.offer(done(id, `source ${id}`, `Câu dịch số ${id}`));
    const lines: string[] = [];
    for (let now = 0; now < 10_000; now += 100) {
      const { line } = pacer.advance(now);
      if (line) lines.push(line);
    }
    expect(lines).toEqual(['Câu dịch số 4', 'Câu dịch số 5', 'Câu dịch số 6', 'Câu dịch số 7']);
  });

  it('shows a long sentence page by page, without repeating the page already read', () => {
    const first =
      'Vì ô nhiễm ánh sáng thời hoàng kim của chúng không phải là vấn đề như ngày nay, chúng thường nằm ở các thành phố,';
    const second = 'dễ tiếp cận hơn những nơi được xây dựng trong thời hiện đại.';
    const pacer = new TranslationPacer();
    pacer.offer(draft(0, 'as light pollution was not a problem', `${first} dễ tiếp`));
    expect(pacer.advance(0).line).toBe(first);
    pacer.offer(done(0, 'As light pollution was not a problem, easier to reach.', `${first} ${second}`));
    pacer.offer(done(1, 'So try again.', 'Hãy thử lại.'));
    expect(pacer.advance(500).line).toBeNull();
    const step = pacer.advance(1_500);
    expect(step.line).toBe(second);
    expect(pacer.advance(1_500 + (step.waitMs ?? 0)).line).toBe('Hãy thử lại.');
  });

  it('shows a rewritten first page before the second one', () => {
    const tail = 'dễ tiếp cận hơn những nơi được xây dựng trong thời hiện đại và cũng rẻ hơn nhiều.';
    const before = 'Vì ô nhiễm ánh sáng lúc đó chưa phải là một vấn đề lớn như ngày nay ở nhiều nơi,';
    const after = 'Do ô nhiễm ánh sáng lúc đó chưa phải là một vấn đề lớn như ngày nay ở nhiều nơi,';
    const pacer = new TranslationPacer();
    pacer.offer(done(0, 'as light pollution was not a problem', before));
    pacer.advance(0);
    pacer.offer(done(0, 'as light pollution was not a problem then', `${before} ${tail}`));
    pacer.offer(done(0, 'as light pollution was not a problem then.', `${after} ${tail}`));
    expect(pacer.advance(200).line).toBe(after);
    expect(pacer.advance(2_000).line).toBe(tail);
  });

  it('goes back a page when the final version no longer joins what was read', () => {
    const start = 'Bộ sưu tập này bao gồm những thứ như vi sinh vật dưới nước, vi tảo và nhiều';
    const tail = 'bọ cánh cứng và rất nhiều loài thực vật khác nữa mà chúng tôi đang giữ.';
    const before = `${start} loài vật khác sống ở dưới đất,`;
    const after = `${start} động vật có vú,`;
    const pacer = new TranslationPacer();
    pacer.offer(draft(0, 'this collection includes many things', `${before} ${tail}`));
    const step = pacer.advance(0);
    expect(step.line).toBe(before);
    expect(pacer.advance(step.waitMs ?? 0).line?.startsWith('bọ cánh cứng')).toBe(true);
    pacer.offer(done(0, 'this collection includes many things.', `${after} ${tail}`));
    expect(pacer.advance(5_000).line).toBe(after);
    expect(pacer.advance(7_000).line).toBe(tail);
  });

  it('goes back a page when the page break moved to words read earlier', () => {
    const start = 'Về phía bắc là một thị trấn lãng mạn và hấp dẫn, nơi này đã nổi tiếng';
    const before = `${start} với người nước ngoài từ rất nhiều năm về trước,`;
    const after = `Xa hơn nữa ${start},`;
    const tail = 'đối với người nước ngoài sau một câu chuyện rực rỡ về vẻ đẹp lộng lẫy của chính nơi này.';
    const pacer = new TranslationPacer();
    pacer.offer(draft(0, 'to the north is a romantic town', `${before} sau một câu chuyện rực rỡ về vẻ đẹp của nơi này`));
    const step = pacer.advance(0);
    expect(step.line).toBe(before);
    pacer.advance(step.waitMs ?? 0);
    pacer.offer(done(0, 'to the north is a romantic town.', `${after} ${tail}`));
    expect(pacer.advance(5_000).line).toBe(after);
    expect(pacer.advance(7_000).line).toBe(tail);
  });

  it('counts characters for languages written without spaces and ignores empty output', () => {
    const pacer = new TranslationPacer();
    pacer.offer(draft(0, 'the brain does not care', '脳はどれを選ぶか気にし'));
    expect(pacer.advance(0).line).toBe('脳はどれを選ぶ');
    pacer.offer(done(1, 'So try again.', '...'));
    expect(pacer.advance(5_000).line).toBeNull();
  });
});
