/** Việc tra một từ: từ điển trả lời trước, nghĩa trong câu tới sau. */
import { orderSenses, type LinePiece, type LookupLanguage, type WordEntry } from '../../domain/word-lookup';
import { lookUpDictionary } from '../../engine/dictionary';
import { lookUpJapanese, type JapaneseLookup } from '../../engine/japanese-dictionary';
import { JapaneseWordTranslator } from '../../engine/japanese-word-translator';
import { WordTranslator, type LineMeaning } from '../../engine/word-translator';

export type MeaningState = LineMeaning | { readonly state: 'searching' | 'downloading' | 'download_failed' };

export interface OpenWord {
  readonly cueId: string;
  readonly line: string;
  readonly lang: LookupLanguage;
  /** Cả từ đang tra. Tiếng Nhật: dài hơn mảnh được bấm khi đó là một dạng chia. */
  readonly piece: LinePiece;
  /** Chỗ được bấm, để khung nghĩa đứng yên khi từ vừa tìm ra dài thêm. */
  readonly anchor: number;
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

async function readJapanese(line: string, pressed: LinePiece): Promise<JapaneseLookup> {
  try {
    return await lookUpJapanese(line, pressed);
  } catch (error: unknown) {
    console.warn('[TinySub sidepanel] Japanese dictionary unavailable:', error);
    return { piece: pressed, entry: null };
  }
}

function isSameWord(open: OpenWord | null, cueId: string, line: string, { start }: LinePiece): boolean {
  if (open?.cueId !== cueId || open.line !== line) return false;
  return start >= open.piece.start && start < open.piece.start + open.piece.text.length;
}

export class WordLookup {
  private readonly english = new WordTranslator();
  private readonly japanese = new JapaneseWordTranslator();
  private current: OpenWord | null = null;
  /** Mỗi lần bấm một số mới; kết quả mang số cũ thì bỏ. */
  private request = 0;

  constructor(private readonly onChange: (word: OpenWord | null) => void) {}

  /** Bấm lại đúng từ đang mở thì đóng. */
  async toggle(cueId: string, line: string, piece: LinePiece, lang: LookupLanguage): Promise<void> {
    if (isSameWord(this.current, cueId, line, piece)) {
      this.close();
      return;
    }
    this.request += 1;
    const { request } = this;
    this.show({ cueId, line, lang, piece, anchor: piece.start, entry: undefined, meaning: SEARCHING });
    if (lang === 'ja') {
      // Phải biết cả từ và các nghĩa của nó rồi mới chọn được nghĩa hợp với câu.
      const found = await readJapanese(line, piece);
      this.update(request, found);
      this.update(request, { meaning: await this.japanese.findMeaning(line, found.piece, found.entry) });
      return;
    }
    await Promise.all([
      readEntry(piece.text).then((entry) => this.update(request, { entry })),
      this.english.findMeaning(line, piece).then((meaning) => this.update(request, { meaning })),
    ]);
  }

  async download(): Promise<void> {
    const opened = this.current;
    if (!opened) return;
    const { request } = this;
    this.update(request, { meaning: { state: 'downloading' } });
    const ready = await (opened.lang === 'ja' ? this.japanese : this.english).download();
    if (!ready) {
      this.update(request, { meaning: { state: 'download_failed' } });
      return;
    }
    const { line, piece, entry = null } = opened;
    const meaning = await (opened.lang === 'ja'
      ? this.japanese.findMeaning(line, piece, entry)
      : this.english.findMeaning(line, piece));
    this.update(request, { meaning });
  }

  close(): void {
    if (this.current) this.show(null);
  }

  dispose(): void {
    this.current = null;
    this.english.close();
    this.japanese.close();
  }

  /** Đã bấm sang từ khác thì kết quả của từ trước bị bỏ. */
  private update(request: number, change: Partial<Pick<OpenWord, 'piece' | 'entry' | 'meaning'>>): void {
    if (!this.current || request !== this.request) return;
    this.show({ ...this.current, ...change });
  }

  private show(word: OpenWord | null): void {
    this.current = word;
    this.onChange(word);
  }
}

/** Nghĩa từ điển xếp theo nghĩa trong câu, khi đã biết. */
export function listSenses({ entry, lang, meaning }: OpenWord): WordEntry['senses'] {
  if (!entry) return [];
  if (lang === 'ja') {
    const chosen = meaning.state === 'ready' ? entry.senses[meaning.senseIndex ?? 0] : undefined;
    return chosen ? [chosen, ...entry.senses.filter((sense) => sense !== chosen)] : entry.senses;
  }
  return orderSenses(entry.senses, meaning.state === 'ready' ? meaning.text : null);
}
