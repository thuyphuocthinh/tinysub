import { describe, expect, it } from 'vitest';
import { mixToMono } from '../mono-mix';
import { isSameFile, NO_EDITS, normalizeStudioDraft } from '../studio-draft';

const SOURCE = { name: 'a.mp4', size: 10, lastModified: 5, isVideo: true };
const CUE = { id: '1', text: 'hi', startSec: 0, endSec: 1, seekable: true, bookmarked: false, createdAt: 0 };
const DRAFT = {
  source: SOURCE,
  options: { lang: 'auto', translateTo: 'vi', translationMode: 'fast' },
  detectedLang: 'en',
  cues: [CUE],
};

describe('domain/studio-draft', () => {
  it('restores a saved draft and ignores anything unusable', () => {
    expect(normalizeStudioDraft(DRAFT)).toEqual({ ...DRAFT, translationState: 'off', edits: NO_EDITS });
    for (const broken of [null, 'x', {}, { ...DRAFT, cues: [] }, { ...DRAFT, source: undefined }]) {
      expect(normalizeStudioDraft(broken)).toBeNull();
    }
  });

  it('recognises the same file when it is chosen again', () => {
    expect(isSameFile(SOURCE, { name: 'a.mp4', size: 10, lastModified: 5 })).toBe(true);
    expect(isSameFile(SOURCE, { name: 'a.mp4', size: 11, lastModified: 5 })).toBe(false);
  });
});

describe('domain/mono-mix', () => {
  const channel = (value: number) => Float32Array.of(value, value);

  it('averages stereo and keeps the centre channel of a film at full level', () => {
    expect([...mixToMono([channel(1), channel(0)])]).toEqual([0.5, 0.5]);
    const film = [channel(0), channel(0), channel(0.5), channel(1), channel(0), channel(0)];
    expect([...mixToMono(film)]).toEqual([0.5, 0.5]);
  });
});
