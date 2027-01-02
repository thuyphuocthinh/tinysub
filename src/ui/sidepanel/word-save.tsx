import { BookmarkCheck, BookmarkPlus } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { getMessages } from '../../domain/i18n';
import { findSavedWord, hasExample, type WordToSave } from '../../domain/saved-words';
import type { AppLocale, TranscriptCue } from '../../domain/tinyasr.types';
import { guessHeadwords } from '../../domain/word-lookup';
import { Button } from '../components/button';
import type { SavedWordsState, SaveProblem } from './use-saved-words';
import { listSenses, type OpenWord } from './word-lookup';

const SAVED_SENSES = 3;

/** Kho từ cùng thông tin của video chứa câu đang xem. */
export interface WordSaving {
  readonly store: SavedWordsState;
  readonly title: string;
  readonly isPrivate: boolean;
}

/** Chữ hoa trong từ tiếng Nhật như "TV" là cách viết của từ, nên giữ nguyên. */
function chooseHeadword({ entry, lang, piece }: OpenWord): string {
  if (lang === 'ja') return entry?.headword ?? piece.text;
  return (entry?.headword ?? guessHeadwords(piece.text).exact.at(-1) ?? piece.text).toLowerCase();
}

function toWordToSave(word: OpenWord, cue: TranscriptCue, title: string): WordToSave {
  const { entry, lang, meaning, piece, line } = word;
  return {
    lang,
    headword: chooseHeadword(word),
    reading: entry?.reading ?? '',
    senses: listSenses(word).slice(0, SAVED_SENSES).map(({ gloss }) => gloss),
    example: {
      line,
      word: piece.text,
      start: piece.start,
      translation: cue.translatedText?.trim() ?? '',
      meaning: meaning.state === 'ready' ? (meaning.text ?? '') : '',
      title,
      startSec: cue.startSec,
    },
  };
}

/** Nằm cố định ở đáy khung nghĩa, nghĩa dài mấy cũng thấy. */
export function WordSaveBar(props: {
  readonly word: OpenWord;
  readonly cue: TranscriptCue;
  readonly saving: WordSaving;
  readonly locale: AppLocale;
}): ReactElement {
  const { word, cue, saving } = props;
  const copy = getMessages(props.locale).savedWords;
  const [problem, setProblem] = useState<SaveProblem | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const target = toWordToSave(word, cue, saving.title);
  const known = findSavedWord(saving.store.words, target);
  const saved = hasExample(known, word.line);
  const waiting = word.entry === undefined || word.meaning.state === 'searching';

  const handlePress = async (): Promise<void> => {
    const failure = await saving.store.toggle(target);
    setProblem(failure);
    setJustSaved(!failure && !saved);
  };

  let label = known ? copy.saveThisLine : copy.save;
  if (saved) label = copy.saved;
  let note = justSaved ? copy.whereToFind : '';
  if (problem) note = problem === 'full' ? copy.full : copy.saveFailed;
  if (saving.isPrivate) note = copy.privateWindow;
  const Icon = saved ? BookmarkCheck : BookmarkPlus;

  return (
    <div className="flex shrink-0 flex-col gap-1 border-t border-border-subtle px-3 py-2">
      <Button
        variant={saved ? 'secondary' : 'soft'}
        size="sm"
        fullWidth
        aria-pressed={saved}
        disabled={saving.isPrivate || (waiting && !saved)}
        onClick={() => void handlePress()}
      >
        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </Button>
      <p role="status" className={problem ? 'm-0 text-[11px] text-danger-ink empty:hidden' : 'm-0 text-[11px] text-ink-secondary empty:hidden'}>{note}</p>
    </div>
  );
}
