import { describe, expect, it } from 'vitest';
import { EMPTY_SESSION_TRANSCRIPT, type TranscriptCue } from '../tinyasr.types';
import { foldForSearch, searchCues, searchSessions } from '../transcript-search';

function cue(id: string, text: string, translatedText?: string): TranscriptCue {
  return { id, text, translatedText, startSec: 0, endSec: 1, seekable: true, bookmarked: false, createdAt: 0 };
}

const CUES = [cue('a', 'History matters', 'Lịch sử rất quan trọng'), cue('b', 'Đường phố đông đúc')];
const SESSIONS = [
  { ...EMPTY_SESSION_TRANSCRIPT, id: 's1', title: 'Bài giảng', cues: CUES },
  { ...EMPTY_SESSION_TRANSCRIPT, id: 's2', title: 'Chuyện đường xa', cues: [cue('c', 'Hello')] },
];

describe('domain/transcript-search', () => {
  it('matches Vietnamese with or without accents in both languages', () => {
    const ids = (query: string) => searchCues(CUES, query).map((item) => item.id);
    expect(ids('lich su')).toEqual(['a']);
    expect(ids('LỊCH  SỬ ')).toEqual(['a']);
    expect(ids('duong')).toEqual(['b']);
    expect(ids('history')).toEqual(['a']);
    expect(ids('  ')).toEqual(['a', 'b']);
    expect(ids('zzz')).toEqual([]);
  });

  it('keeps marks that are part of the letter in other scripts', () => {
    expect(foldForSearch('が')).not.toBe(foldForSearch('か'));
    expect(foldForSearch('한국어')).toBe('한국어');
  });

  it('finds sessions by title or by what was said', () => {
    const find = (query: string) =>
      searchSessions(SESSIONS, query).map(({ session, cues }) => [session.id, cues.length]);
    expect(find('duong')).toEqual([['s1', 1], ['s2', 0]]);
    expect(find('hello')).toEqual([['s2', 1]]);
    expect(find('')).toEqual([['s1', 0], ['s2', 0]]);
  });
});
