import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LinePiece, WordEntry } from '../../../domain/word-lookup';
import type { JapaneseLookup } from '../../../engine/japanese-dictionary';
import type { LineMeaning } from '../../../engine/word-translator';
import { listSenses, WordLookup, type OpenWord } from '../word-lookup';

const engine = vi.hoisted(() => ({
  lookUp: vi.fn<(word: string) => Promise<WordEntry | null>>(),
  findMeaning: vi.fn<(line: string, piece: LinePiece) => Promise<LineMeaning>>(),
  download: vi.fn<() => Promise<boolean>>(),
  close: vi.fn(),
  lookUpJapanese: vi.fn<(line: string, pressed: LinePiece) => Promise<JapaneseLookup>>(),
  findJapaneseMeaning: vi.fn<(line: string, piece: LinePiece, entry: WordEntry | null) => Promise<LineMeaning>>(),
}));

vi.mock('../../../engine/dictionary', () => ({ lookUpDictionary: engine.lookUp }));
vi.mock('../../../engine/japanese-dictionary', () => ({ lookUpJapanese: engine.lookUpJapanese }));
vi.mock('../../../engine/japanese-word-translator', () => ({
  JapaneseWordTranslator: class {
    findMeaning = engine.findJapaneseMeaning;
    download = engine.download;
    close = engine.close;
  },
}));
vi.mock('../../../engine/word-translator', () => ({
  WordTranslator: class {
    findMeaning = engine.findMeaning;
    download = engine.download;
    close = engine.close;
  },
}));

const LINE = 'The dam broke.';
const DAM: LinePiece = { text: 'dam', start: 4, isWord: true };
const BROKE: LinePiece = { text: 'broke', start: 8, isWord: true };
const DAM_ENTRY: WordEntry = {
  headword: 'dam',
  senses: [{ pos: 'noun', gloss: 'Vật mẹ.' }, { pos: 'noun', gloss: 'Đập (ngăn nước).' }],
};

describe('ui/sidepanel/word-lookup', () => {
  let shown: OpenWord | null = null;
  let lookup: WordLookup;

  beforeEach(() => {
    vi.resetAllMocks();
    shown = null;
    lookup = new WordLookup((word) => (shown = word));
    engine.lookUp.mockResolvedValue(DAM_ENTRY);
    engine.findMeaning.mockResolvedValue({ state: 'ready', text: 'đập' });
  });

  it('shows the dictionary without waiting for the translation, then sorts by it', async () => {
    let answer: (meaning: LineMeaning) => void = () => undefined;
    engine.findMeaning.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const done = lookup.toggle('a', LINE, DAM, 'en');
    await vi.waitFor(() => expect(shown?.entry).toEqual(DAM_ENTRY));
    expect(shown?.meaning.state).toBe('searching');
    answer({ state: 'ready', text: 'đập' });
    await done;
    expect(shown && listSenses(shown)[0]?.gloss).toBe('Đập (ngăn nước).');
  });

  it('closes when the same word is pressed again', async () => {
    await lookup.toggle('a', LINE, DAM, 'en');
    await lookup.toggle('a', LINE, { ...DAM }, 'en');
    expect(shown).toBeNull();
  });

  it('drops late answers of an earlier word', async () => {
    let answerDam: (entry: WordEntry) => void = () => undefined;
    engine.lookUp.mockReturnValueOnce(new Promise((resolve) => (answerDam = resolve)));
    engine.lookUp.mockResolvedValueOnce(null);
    const first = lookup.toggle('a', LINE, DAM, 'en');
    await lookup.toggle('a', LINE, BROKE, 'en');
    answerDam(DAM_ENTRY);
    await first;
    expect(shown).toMatchObject({ piece: BROKE, entry: null });
  });

  it('still answers when the dictionary cannot be read', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    engine.lookUp.mockRejectedValue(new Error('missing'));
    await lookup.toggle('a', LINE, DAM, 'en');
    expect(shown).toMatchObject({ entry: null, meaning: { state: 'ready', text: 'đập' } });
  });

  it('grows a Japanese fragment into the whole word and puts the meaning of the line first', async () => {
    const line = '急に食べた';
    const whole: LinePiece = { text: '食べた', start: 2, isWord: true };
    const entry: WordEntry = { headword: '食べる', reading: 'たべる', senses: [{ pos: 'verb', gloss: 'to eat' }, { pos: 'verb', gloss: 'to live on' }] };
    engine.lookUpJapanese.mockResolvedValue({ piece: whole, entry });
    engine.findJapaneseMeaning.mockResolvedValue({ state: 'ready', text: 'sống nhờ', senseIndex: 1 });
    await lookup.toggle('a', line, { text: 'た', start: 4, isWord: true }, 'ja');
    expect(shown).toMatchObject({ piece: whole, anchor: 4, entry });
    expect(shown && listSenses(shown).map(({ gloss }) => gloss)).toEqual(['to live on', 'to eat']);
    expect(engine.findJapaneseMeaning).toHaveBeenCalledWith(line, whole, entry);
    await lookup.toggle('a', line, { text: '食', start: 2, isWord: true }, 'ja');
    expect(shown).toBeNull();
  });

  it('downloads the translation only when asked, and says so when that fails', async () => {
    engine.findMeaning.mockResolvedValueOnce({ state: 'needs_download' });
    await lookup.toggle('a', LINE, DAM, 'en');
    expect(engine.download).not.toHaveBeenCalled();
    engine.download.mockResolvedValueOnce(false);
    await lookup.download();
    expect(shown?.meaning.state).toBe('download_failed');
    engine.download.mockResolvedValueOnce(true);
    await lookup.download();
    expect(shown?.meaning).toEqual({ state: 'ready', text: 'đập' });
  });
});
