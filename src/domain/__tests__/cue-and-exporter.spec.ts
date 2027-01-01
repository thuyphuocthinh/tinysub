import { describe, expect, it } from 'vitest';
import {
  bookmarkLatestCue,
  extractCommittedChunks,
  mergeCommittedCue,
  toggleCueBookmark,
} from '../cue-builder';
import {
  exportToMarkdown,
  exportToSrt,
  exportToVtt,
  formatDisplayTimestamp,
  formatSrtTimestamp,
  formatVttTimestamp,
  splitCueForSubtitleFormat,
  wrapSubtitleLines,
} from '../subtitle-exporter';
import type { TinyAsrWord, TranscriptCue } from '../tinyasr.types';

describe('domain/cue-builder', () => {
  it('turns each committed sentence into its own timed line and ignores partials (TC-01, TC-02)', () => {
    const extract = (words: readonly TinyAsrWord[], lang = 'vi') =>
      extractCommittedChunks([{ type: 'commit', words }], lang, 100_000);
    const partial = { type: 'partial', open: [{ text: 'ignored' }], tail: [] } as const;
    expect(extractCommittedChunks([partial], 'vi', 0)).toEqual([]);

    const [single, ...none] = extract([
      { text: 'Xin', start: 10.2, end: 10.6 },
      { text: 'chào', start: 10.6, end: 11.4 },
      { text: ',', join: true },
      { text: 'mọi', start: 11.5, end: 12.1 },
      { text: 'người.', start: 12.1, end: 13.0 },
    ]);
    expect(none).toEqual([]);
    expect(single?.text).toBe('Xin chào, mọi người.');
    expect([single?.startAt, single?.endAt]).toEqual([97_200, 100_000]);

    const dialogue = extract(
      [
        { text: 'Mr.', start: 1, end: 1.2 },
        { text: 'Lee?', start: 1.2, end: 2 },
        { text: 'Yes,', start: 3, end: 3.5 },
        { text: 'here.', start: 3.5, end: 4, spokenEndAt: 54_000 },
      ],
      'en',
    );
    expect(dialogue.map((item) => item.text)).toEqual(['Mr. Lee?', 'Yes, here.']);
    expect(dialogue.map((item) => [item.startAt, item.endAt])).toEqual([[51_000, 52_000], [53_000, 54_000]]);

    const japanese = extract([{ text: '公用語です。半数が好みます。.', start: 0, end: 7 }], 'ja');
    expect(japanese.map((item) => item.text)).toEqual(['公用語です。', '半数が好みます。']);
    expect(japanese[0]?.endAt).toBeCloseTo(japanese[1]?.startAt ?? 0, 3);
    expect([japanese[0]?.startAt, japanese[1]?.endAt]).toEqual([93_000, 100_000]);
    expect(extract([{ text: 'Hello' }])[0]?.startAt).toBeLessThanOrEqual(98_800);
  });

  it('merges non-terminal fragments and starts new cues on boundaries or backward seek (TC-03, TC-04)', () => {
    let cues = mergeCommittedCue([], {
      text: 'Hôm nay mình',
      startSec: 12,
      endSec: 14,
      seekable: true,
      createdAt: 1_000,
    });
    cues = mergeCommittedCue(cues, {
      text: 'sẽ hướng dẫn cài đặt.',
      startSec: 14.5,
      endSec: 17,
      seekable: true,
      createdAt: 2_000,
    });
    expect(cues).toHaveLength(1);
    expect(cues[0]?.text).toBe('Hôm nay mình sẽ hướng dẫn cài đặt.');
    expect(cues[0]?.startSec).toBe(12);
    expect(cues[0]?.endSec).toBe(17);

    cues = mergeCommittedCue(cues, {
      text: 'Bước đầu tiên',
      startSec: 17.2,
      endSec: 19,
      seekable: true,
      createdAt: 3_000,
    });
    expect(cues).toHaveLength(2);

    cues = mergeCommittedCue(cues, {
      text: 'Quay lại đoạn đầu',
      startSec: 3,
      endSec: 5,
      seekable: true,
      createdAt: 4_000,
    });
    expect(cues).toHaveLength(3);
  });

  it('toggles individual bookmarks and bookmarks latest cue cleanly (TC-05)', () => {
    expect(bookmarkLatestCue([])).toEqual({ cues: [], changed: false, bookmarkedCue: null });

    const cues = mergeCommittedCue([], {
      text: 'Điểm quan trọng cần nhớ.',
      startSec: 42,
      endSec: 45,
      seekable: true,
      createdAt: 5_000,
    });
    const firstMark = bookmarkLatestCue(cues);
    expect(firstMark.changed).toBe(true);
    expect(firstMark.bookmarkedCue?.bookmarked).toBe(true);

    const repeatMark = bookmarkLatestCue(firstMark.cues);
    expect(repeatMark.changed).toBe(false);

    const id = firstMark.bookmarkedCue?.id ?? '';
    const unbookmarked = toggleCueBookmark(firstMark.cues, id);
    expect(unbookmarked[0]?.bookmarked).toBe(false);
  });
});

describe('domain/subtitle-exporter', () => {
  it('formats display, SRT, and VTT timestamps including clamping invalid values (TC-06)', () => {
    expect(formatDisplayTimestamp(-5)).toBe('00:00');
    expect(formatDisplayTimestamp(Number.NaN)).toBe('00:00');
    expect(formatDisplayTimestamp(252)).toBe('04:12');
    expect(formatDisplayTimestamp(3_665)).toBe('1:01:05');
    expect(formatSrtTimestamp(65.432)).toBe('00:01:05,432');
    expect(formatVttTimestamp(65.432)).toBe('00:01:05.432');
  });

  it('enforces <= 42 chars/line and max 2 lines/cue when exporting SRT and VTT (TC-07)', () => {
    const longCue: TranscriptCue = {
      id: 'cue-1',
      text: 'Đây là một câu phụ đề rất dài để kiểm chứng thuật toán tự động ngắt dòng chuẩn bốn mươi hai ký tự và chia khung liên tiếp không bao giờ bị tràn màn hình.',
      startSec: 10,
      endSec: 22,
      seekable: true,
      bookmarked: false,
      createdAt: 100,
    };

    const segments = splitCueForSubtitleFormat(longCue);
    expect(segments.length).toBeGreaterThan(1);
    for (const seg of segments) {
      expect(seg.lines.length).toBeLessThanOrEqual(2);
      for (const line of seg.lines) {
        expect(line.length).toBeLessThanOrEqual(42);
      }
    }
    expect(segments[0]?.startSec).toBe(10);
    expect(segments[segments.length - 1]?.endSec).toBe(22);

    const longTokenLines = wrapSubtitleLines('a'.repeat(50), 42);
    expect(longTokenLines).toEqual(['a'.repeat(42), 'a'.repeat(8)]);

    const srt = exportToSrt([longCue]);
    expect(srt).toContain('1\n00:00:10,000 --> ');
    const vtt = exportToVtt([longCue]);
    expect(vtt.startsWith('WEBVTT\n\n')).toBe(true);
    expect(exportToVtt([])).toBe('WEBVTT\n');
  });

  it('exports Markdown notes highlighting bookmarked cues and supporting bookmarksOnly (TC-08)', () => {
    const cues: TranscriptCue[] = [
      {
        id: 'c1',
        text: 'Giới thiệu tổng quan',
        startSec: 5,
        endSec: 8,
        seekable: true,
        bookmarked: false,
        createdAt: 1,
      },
      {
        id: 'c2',
        text: 'Công thức tối ưu hiệu năng quan trọng',
        startSec: 125,
        endSec: 130,
        seekable: true,
        bookmarked: true,
        createdAt: 2,
      },
    ];

    const allMd = exportToMarkdown(cues, { title: 'Bài giảng AI' });
    expect(allMd).toContain('# Bài giảng AI');
    expect(allMd).toContain('- [00:05] Giới thiệu tổng quan');
    expect(allMd).toContain('- **[02:05]** ★ Công thức tối ưu hiệu năng quan trọng');

    const onlyBookmarks = exportToMarkdown(cues, { title: 'Bài giảng AI', bookmarksOnly: true });
    expect(onlyBookmarks).not.toContain('Giới thiệu tổng quan');
    expect(onlyBookmarks).toContain('- **[02:05]** ★ Công thức tối ưu hiệu năng quan trọng');
  });
});
