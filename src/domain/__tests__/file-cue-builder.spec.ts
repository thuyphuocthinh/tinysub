import { describe, expect, it } from 'vitest';
import {
  buildCuesFromTimedWords,
  formatFileSize,
  MAX_STUDIO_FILE_BYTES,
  updateCueText,
  updateCueTranslationText,
  validateStudioFile,
} from '../file-cue-builder';
import type { TinyAsrWord } from '../tinyasr.types';

describe('domain/file-cue-builder', () => {
  it('segments timed words by punctuation, newlines, and silence gaps (TC-F1)', () => {
    const words: TinyAsrWord[] = [
      { text: 'Welcome', start: 0.2, end: 0.6 },
      { text: 'to', start: 0.6, end: 0.8 },
      { text: 'TinySub', start: 0.8, end: 1.3 },
      { text: 'Studio', start: 1.3, end: 1.8 },
      { text: '.', start: 1.8, end: 1.9, join: true },
      { text: 'Next', start: 2.0, end: 2.4 },
      { text: 'sentence', start: 2.4, end: 3.0 },
      { text: '\n' },
      { text: 'After', start: 3.2, end: 3.6 },
      { text: 'newline', start: 3.6, end: 4.1 },
      { text: 'After', start: 6.0, end: 6.4 },
      { text: 'pause', start: 6.4, end: 6.9 },
    ];

    const cues = buildCuesFromTimedWords(words);
    expect(cues).toHaveLength(4);
    expect(cues[0]).toMatchObject({
      text: 'Welcome to TinySub Studio.',
      startSec: 0.2,
      endSec: 1.9,
      seekable: true,
    });
    expect(cues[1]).toMatchObject({ text: 'Next sentence', startSec: 2.0, endSec: 3.0 });
    expect(cues[2]).toMatchObject({ text: 'After newline', startSec: 3.2, endSec: 4.1 });
    expect(cues[3]).toMatchObject({ text: 'After pause', startSec: 6.0, endSec: 6.9 });
  });

  it('splits unbroken long runs cleanly and returns empty for empty input (TC-F2)', () => {
    expect(buildCuesFromTimedWords([])).toEqual([]);

    const longWords: TinyAsrWord[] = Array.from({ length: 24 }, (_, idx) => ({
      text: `word${idx + 1}`,
      start: idx * 0.4,
      end: idx * 0.4 + 0.35,
    }));
    const cues = buildCuesFromTimedWords(longWords);
    expect(cues.length).toBeGreaterThanOrEqual(2);
    for (const cue of cues) {
      expect(cue.text.length).toBeLessThanOrEqual(84);
      expect(cue.endSec - cue.startSec).toBeLessThanOrEqual(6.6);
    }
  });

  it('splits a long sentence evenly instead of leaving a word or two behind', () => {
    const text = 'which was to foreigners after a glowing account of its splendours recorded there by Lord Byron.';
    const words = text.split(' ').map((word, at) => ({ text: word, start: at * 0.35, end: at * 0.35 + 0.34 }));
    const cues = buildCuesFromTimedWords(words);
    expect(cues.map((cue) => cue.text).join(' ')).toBe(text);
    expect(cues).toHaveLength(2);
    for (const cue of cues) expect(cue.text.length).toBeGreaterThan(30);
  });

  it('prefers to split after a comma', () => {
    const text = 'The hospital has followed protocol for infection control, including separating the patient from others to be safe.';
    const words = text.split(' ').map((word, at) => ({ text: word, start: at * 0.4, end: at * 0.4 + 0.39 }));
    expect(buildCuesFromTimedWords(words)[0]?.text).toBe('The hospital has followed protocol for infection control,');
  });

  it('keeps a very short line on screen long enough to read, without covering the next one', () => {
    const cues = buildCuesFromTimedWords([
      { text: 'Yes', start: 1, end: 1.2 },
      { text: '\n' },
      { text: 'No', start: 1.6, end: 1.8 },
    ]);
    expect(cues.map((cue) => [cue.startSec, cue.endSec])).toEqual([[1, 1.6], [1.6, 2.433]]);
  });

  it('edits original and translated cue text immutably (TC-F3)', () => {
    const cues = buildCuesFromTimedWords([
      { text: 'Helo', start: 0, end: 0.5 },
      { text: 'world.', start: 0.5, end: 1.0 },
    ]);
    const cueId = cues[0]?.id ?? '';

    const edited = updateCueText(cues, cueId, '  Hello world.  ');
    expect(edited[0]?.text).toBe('Hello world.');
    expect(cues[0]?.text).toBe('Helo world.');
    expect(updateCueText(edited, cueId, '   ')[0]?.text).toBe('Hello world.');

    const withTrans = updateCueTranslationText(edited, cueId, 'Xin chào thế giới.');
    expect(withTrans[0]?.translatedText).toBe('Xin chào thế giới.');
    const cleared = updateCueTranslationText(withTrans, cueId, '  ');
    expect(cleared[0]?.translatedText).toBeUndefined();
  });

  it('validates media file format and size limits cleanly (TC-F4)', () => {
    expect(validateStudioFile('clip.mp4', 'video/mp4', 1024)).toEqual({ ok: true });
    expect(validateStudioFile('voice.m4a', '', 2048)).toEqual({ ok: true });
    expect(validateStudioFile('empty.mp3', 'audio/mpeg', 0)).toEqual({
      ok: false,
      reason: 'empty_file',
    });
    expect(validateStudioFile('huge.mp4', 'video/mp4', MAX_STUDIO_FILE_BYTES + 1)).toEqual({
      ok: false,
      reason: 'file_too_large',
    });
    expect(validateStudioFile('doc.pdf', 'application/pdf', 1024)).toEqual({
      ok: false,
      reason: 'unsupported_format',
    });
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(2_048)).toBe('2.0 KB');
    expect(formatFileSize(5 * 1024 * 1024)).toBe('5.0 MB');
  });

  it('splits oversized multi-sentence Japanese tokens into intact CJK sentences with interpolated timestamps', () => {
    const japaneseChunk =
      '佐藤様、本日はお忙しい中ありがとうございます。前回お出しした間取り、特にキッチンの動線は、奥様にも気に入っていただけたようで。';
    const cues = buildCuesFromTimedWords([{ text: japaneseChunk, start: 1, end: 20 }]);

    expect(cues).toHaveLength(2);
    expect(cues[0]?.text).toBe('佐藤様、本日はお忙しい中ありがとうございます。');
    expect(cues[1]?.text).toBe('前回お出しした間取り、特にキッチンの動線は、奥様にも気に入っていただけたようで。');
    expect(cues[0]?.startSec).toBe(1);
    expect(cues[0]?.endSec).toBeLessThan(12);
    for (const cue of cues) {
      expect(cue.text.length).toBeLessThanOrEqual(50);
    }
  });
});
