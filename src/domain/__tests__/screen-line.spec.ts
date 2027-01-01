import { describe, expect, it } from 'vitest';
import {
  findSavedLine,
  followCaption,
  settleWaitingLine,
  toLineExcerpt,
} from '../screen-line';
import type { TranscriptCue } from '../tinyasr.types';

const cue = (id: string, text: string): TranscriptCue => ({
  id,
  text,
  startSec: 0,
  endSec: 1,
  seekable: true,
  bookmarked: false,
  createdAt: 0,
});
const WAITING = { caption: 'The aspect of this format', guess: null };

describe('domain/screen-line', () => {
  it('finds the line on screen only when it is really the same line', () => {
    const cues = [cue('a', 'We are going to the market today.'), cue('b', 'It was closed.')];
    expect(findSavedLine(cues, 'going to the market')?.id).toBe('a');
    expect(findSavedLine(cues, 'The museum opens tomorrow')).toBeNull();
  });

  it('follows the words of the same line as they grow, not the next line', () => {
    const grown = followCaption(WAITING, 'The aspect of this format is three to two');
    expect(grown.caption).toBe('The aspect of this format is three to two');
    expect(followCaption(grown, 'Many people like birds')).toBe(grown);
  });

  it('skips the previous line when it is saved late', () => {
    const first = settleWaitingLine(WAITING, [cue('prev', 'Many people like birds.')]);
    expect(first.cue).toBeNull();
    const second = settleWaitingLine(first.line, [cue('right', 'The aspect of this format is 3:2.')]);
    expect(second.cue?.id).toBe('right');
  });

  it('falls back to the line saved first when every word was corrected', () => {
    const first = settleWaitingLine(WAITING, [cue('likely', 'Cabbage juice changes colour.')]);
    const second = settleWaitingLine(first.line, [cue('later', 'It depends on the acid.')]);
    expect(second.cue?.id).toBe('likely');
  });

  it('shortens long lines without cutting a word', () => {
    expect(toLineExcerpt('Short line.')).toBe('Short line.');
    expect(toLineExcerpt('Each year the website gets remodeled, but old versions stay')).toBe(
      'Each year the website gets remodeled, but…',
    );
    expect(toLineExcerpt('金'.repeat(40))).toBe(`${'金'.repeat(22)}…`);
  });
});
