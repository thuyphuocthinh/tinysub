/** Việc tra một từ: từ điển trả lời trước, nghĩa trong câu tới sau. */
import { orderSenses, type LinePiece, type WordEntry } from '../../domain/word-lookup';
import { lookUpDictionary } from '../../engine/dictionary';
import { WordTranslator, type LineMeaning } from '../../engine/word-translator';

export type MeaningState = LineMeaning | { readonly state: 'searching' | 'downloading' | 'download_failed' };

export interface OpenWord {
  readonly cueId: string;
  readonly line: string;
  readonly piece: LinePiece;
  /** `undefined` khi còn đang tra, `null` khi từ điển không có. */
  readonly entry: WordEntry | null | undefined;
  readonly meaning: MeaningState;
}

const SEARCHING: MeaningState = { state: 'searching' };

async function readEntry(word: string): Promise<WordEntry | null> {
  try {
    return await lookUpDictionary(word);
  } catch (error: unknown) {
    console.warn('[TinySub sidepanel] Dictionary unavailable:', error);
    return null;
  }
}

export class WordLookup {
  private readonly translator = new WordTranslator();
  private current: OpenWord | null = null;

  constructor(private readonly onChange: (word: OpenWord | null) => void) {}

  /** Bấm lại đúng từ đang mở thì đóng. */
  async toggle(cueId: string, line: string, piece: LinePiece): Promise<void> {
    const { current } = this;
    if (current?.cueId === cueId && current.piece.start === piece.start && current.line === line) {
      this.close();
      return;
    }
    const opened: OpenWord = { cueId, line, piece, entry: undefined, meaning: SEARCHING };
    this.show(opened);
    await Promise.all([
      readEntry(piece.text).then((entry) => this.update(opened, { entry })),
      this.translator.findMeaning(line, piece).then((meaning) => this.update(opened, { meaning })),
    ]);
  }

  async download(): Promise<void> {
    const opened = this.current;
    if (!opened) return;
    this.update(opened, { meaning: { state: 'downloading' } });
    const ready = await this.translator.download();
    if (!ready) {
      this.update(opened, { meaning: { state: 'download_failed' } });
      return;
    }
    const meaning = await this.translator.findMeaning(opened.line, opened.piece);
    this.update(opened, { meaning });
  }

  close(): void {
    if (this.current) this.show(null);
  }

  dispose(): void {
    this.current = null;
    this.translator.close();
  }

  /** Đã bấm sang từ khác thì kết quả của từ trước bị bỏ. */
  private update(opened: OpenWord, change: Partial<Pick<OpenWord, 'entry' | 'meaning'>>): void {
    const { current } = this;
    if (current?.cueId !== opened.cueId || current.piece !== opened.piece) return;
    this.show({ ...current, ...change });
  }

  private show(word: OpenWord | null): void {
    this.current = word;
    this.onChange(word);
  }
}

/** Nghĩa từ điển xếp theo nghĩa trong câu, khi đã biết. */
export function listSenses({ entry, meaning }: OpenWord): WordEntry['senses'] {
  if (!entry) return [];
  return orderSenses(entry.senses, meaning.state === 'ready' ? meaning.text : null);
}
