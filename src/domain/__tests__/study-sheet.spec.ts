import { describe, expect, it } from 'vitest';
import { exportToStudySheet } from '../study-sheet';
import type { TranscriptCue } from '../tinyasr.types';

const LABELS = {
  time: 'Mốc giờ',
  original: 'Câu gốc',
  translation: 'Bản dịch',
  pinned: 'Câu đã ghim',
  lineCount: '2 câu',
};
const cue = (patch: Partial<TranscriptCue>): TranscriptCue => ({
  id: 'a',
  text: 'Hello',
  startSec: 65,
  endSec: 66,
  seekable: true,
  bookmarked: false,
  createdAt: 0,
  ...patch,
});
const sheetOf = (cues: readonly TranscriptCue[], title = 'Phim') =>
  exportToStudySheet(cues, { title, locale: 'vi', labels: LABELS });

describe('domain/study-sheet', () => {
  it('puts the original and the translation side by side, in video order', () => {
    const sheet = sheetOf([
      cue({ translatedText: 'Xin chào' }),
      cue({ id: 'b', text: 'First', startSec: 5, bookmarked: true }),
    ]);
    expect(sheet).toContain('<td dir="auto">01:05</td><td dir="auto">Hello</td><td dir="auto">Xin chào</td>');
    expect(sheet.indexOf('First')).toBeLessThan(sheet.indexOf('Hello'));
    expect(sheet.match(/<tr class="pinned">/g)).toHaveLength(1);
    expect(sheet).toContain('<td dir="auto">First</td><td dir="auto"></td>');
  });

  it('never runs code or loads anything, whatever the page title or line says', () => {
    const sheet = sheetOf([cue({ text: '<script>alert(1)</script>' })], '"><img src=x onerror=alert(1)>');
    expect(sheet).not.toMatch(/<script|<img|https?:/);
    expect(sheet).toContain("default-src 'none'");
    expect(sheet).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });
});
