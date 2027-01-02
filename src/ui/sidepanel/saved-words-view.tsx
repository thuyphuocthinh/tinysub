import { Bookmark, Download, Eye, EyeOff, NotebookText, Search, Trash2, Undo2 } from 'lucide-react';
import { useMemo, useState, type ReactElement } from 'react';
import { getMessages } from '../../domain/i18n';
import { getSpokenText, getWordId, listMeanings, searchSavedWords, splitAtWord, type SavedWord, type WordExample } from '../../domain/saved-words';
import { exportWordsToAnki, exportWordsToCsv, exportWordsToSheet, type SavedWordLabels } from '../../domain/saved-words-export';
import { formatDisplayTimestamp } from '../../domain/subtitle-exporter';
import type { AppLocale } from '../../domain/tinyasr.types';
import type { LookupLanguage } from '../../domain/word-lookup';
import { Button } from '../components/button';
import { EmptyState } from '../components/empty-state';
import { InlineAlert } from '../components/inline-alert';
import { SearchInput } from '../components/search-input';
import { buildFilename, downloadTextFile } from '../lib/download-file';
import { SpeakButton, useVoiceState } from './speak-button';
import type { SavedWordsState, SaveProblem } from './use-saved-words';

function ExampleLine(props: { readonly example: WordExample; readonly lang: LookupLanguage; readonly masked: boolean }): ReactElement {
  const { example, masked } = props;
  const [before, word, after] = splitAtWord(example);
  return (
    <li className="flex flex-col gap-0.5 border-l-2 border-accent-border pl-2 leading-snug">
      <span lang={props.lang} className="text-xs break-words text-ink-primary">
        {before}
        {word && <strong className="font-bold">{word}</strong>}
        {after}
      </span>
      {!masked && example.translation && <span className="text-xs font-medium break-words text-accent-ink">{example.translation}</span>}
      <span className="line-clamp-1 text-[11px] break-all text-ink-muted tabular-nums">
        {[formatDisplayTimestamp(example.startSec), example.title].filter(Boolean).join(' · ')}
      </span>
    </li>
  );
}

function SavedWordRow(props: {
  readonly word: SavedWord;
  readonly locale: AppLocale;
  readonly masked: boolean;
  readonly canSpeak: boolean;
  readonly onReveal: () => void;
  readonly onDelete: () => void;
}): ReactElement {
  const { word, masked } = props;
  const copy = getMessages(props.locale).savedWords;
  const { headword, reading, lang, examples } = word;
  const meanings = listMeanings(word).join('; ');
  return (
    <li className="relative flex shrink-0 flex-col gap-1.5 rounded-xl border border-border-strong bg-surface-card p-2.5 [contain-intrinsic-size:auto_140px] [content-visibility:auto]">
      <div className="flex min-h-7 items-center gap-1 pr-9">
        <p lang={lang} className="m-0 min-w-0 text-sm leading-snug font-bold break-words text-ink-primary">
          {headword}
          {!masked && reading && <span className="ml-2 text-xs font-medium whitespace-nowrap text-accent-ink">{reading}</span>}
        </p>
        {props.canSpeak && <SpeakButton word={headword} spoken={getSpokenText(word)} lang={lang} locale={props.locale} />}
      </div>
      <Button variant="ghost" size="icon" className="absolute top-1.5 right-1.5" aria-label={copy.deleteWord(headword)} title={copy.deleteWord(headword)} onClick={props.onDelete}>
        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
      </Button>
      {masked ? (
        <Button variant="soft" size="none" className="h-7 gap-1 self-start px-2 text-[11px]" aria-label={copy.revealMeaning(headword)} onClick={props.onReveal}>
          <Eye className="h-3 w-3" aria-hidden="true" />
          {copy.reveal}
        </Button>
      ) : (
        <div className="flex flex-col gap-0.5">
          {meanings && <p lang="vi" className="m-0 text-[13px] leading-snug font-semibold break-words text-accent-ink">{meanings}</p>}
          {word.senses.length > 0 && <p lang={lang === 'ja' ? 'en' : 'vi'} className="m-0 text-xs leading-snug break-words text-ink-secondary">{word.senses.join(' · ')}</p>}
        </div>
      )}
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        {examples.map((example) => (
          <ExampleLine key={example.line} example={example} lang={lang} masked={masked} />
        ))}
      </ul>
    </li>
  );
}

function SavedWordsExport({ words, locale }: { readonly words: readonly SavedWord[]; readonly locale: AppLocale }): ReactElement {
  const copy = getMessages(locale).savedWords;
  const labels: SavedWordLabels = {
    title: copy.title,
    count: copy.count(words.length),
    word: copy.columnWord,
    reading: copy.columnReading,
    meaning: copy.columnMeaning,
    dictionary: copy.columnDictionary,
    line: copy.columnLine,
    translation: copy.columnTranslation,
    video: copy.columnVideo,
    source: copy.source,
  };
  return (
    <footer className="grid grid-cols-[1fr_auto_auto] gap-1.5 border-t border-border-subtle bg-surface-card px-3.5 py-2.5">
      <Button variant="soft" size="sm" className="min-w-0 px-2" title={copy.sheetHint} disabled={words.length === 0} onClick={() => downloadTextFile(exportWordsToSheet(words, locale, labels), buildFilename(copy.title, 'html'), 'text/html')}>
        <NotebookText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{copy.sheet}</span>
      </Button>
      <Button variant="secondary" size="sm" className="px-2" title={copy.csvHint} disabled={words.length === 0} onClick={() => downloadTextFile(exportWordsToCsv(words, labels), buildFilename(copy.title, 'csv'), 'text/csv')}>
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span translate="no">.CSV</span>
      </Button>
      <Button variant="secondary" size="sm" className="px-2" title={copy.ankiHint} disabled={words.length === 0} onClick={() => downloadTextFile(exportWordsToAnki(words), buildFilename(`${copy.title} anki`, 'txt'), 'text/plain')}>
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span translate="no">Anki</span>
      </Button>
    </footer>
  );
}

function UndoNotice(props: { readonly locale: AppLocale; readonly word: SavedWord; readonly onUndo: () => void }): ReactElement {
  const copy = getMessages(props.locale).savedWords;
  return (
    <div role="status" className="flex items-center justify-between gap-2 text-xs font-medium text-ink-primary">
      <span className="min-w-0 break-words">{copy.deleted(props.word.headword)}</span>
      <Button variant="soft" size="sm" className="shrink-0" onClick={props.onUndo}>
        <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{copy.undo}</span>
      </Button>
    </div>
  );
}

function MaskToolbar(props: {
  readonly locale: AppLocale;
  readonly label: string;
  readonly hidden: boolean;
  readonly onToggle: () => void;
}): ReactElement {
  const Icon = props.hidden ? EyeOff : Eye;
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 className="m-0 text-xs font-medium text-ink-secondary tabular-nums">{props.label}</h2>
      <Button variant={props.hidden ? 'soft' : 'secondary'} size="sm" className="px-2.5" aria-pressed={props.hidden} onClick={props.onToggle}>
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{getMessages(props.locale).savedWords.hideMeanings}</span>
      </Button>
    </div>
  );
}

const NOTHING_REVEALED: ReadonlySet<string> = new Set();

export function SavedWordsView(props: {
  readonly locale: AppLocale;
  readonly saved: SavedWordsState;
  readonly switcher: ReactElement;
}): ReactElement {
  const { locale, saved } = props;
  const { savedWords: copy, sidepanel } = getMessages(locale);
  const { words, removed } = saved;
  const [query, setQuery] = useState('');
  const [hidden, setHidden] = useState(false);
  const [revealed, setRevealed] = useState(NOTHING_REVEALED);
  const [problem, setProblem] = useState<SaveProblem | null>(null);
  const voices = { en: useVoiceState('en'), ja: useVoiceState('ja') };
  const shown = useMemo(() => searchSavedWords(words, query), [words, query]);
  const toggleHidden = (): void => {
    setRevealed(NOTHING_REVEALED);
    setHidden(!hidden);
  };
  const isEmpty = words.length === 0;

  return (
    <>
      <div className="flex flex-col gap-2 border-b border-border-subtle px-3.5 py-2.5">
        {props.switcher}
        {!isEmpty && (
          <>
            <SearchInput name="saved-words-search" value={query} onChange={setQuery} placeholder={copy.searchPlaceholder} clearLabel={sidepanel.clearSearchLabel} />
            <MaskToolbar locale={locale} label={query.trim() ? copy.found(shown.length) : copy.count(words.length)} hidden={hidden} onToggle={toggleHidden} />
          </>
        )}
        {problem && <InlineAlert tone="error">{copy.saveFailed}</InlineAlert>}
        {removed && <UndoNotice locale={locale} word={removed} onUndo={() => void saved.undoRemove().then(setProblem)} />}
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-3.5 py-2.5">
        {isEmpty && <EmptyState icon={<Bookmark className="h-6 w-6" />} title={copy.emptyTitle} description={copy.emptyDesc} />}
        {!isEmpty && shown.length === 0 && <EmptyState icon={<Search className="h-6 w-6" />} title={sidepanel.emptySearchTitle} description={sidepanel.emptySearchDesc} />}
        {shown.length > 0 && (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {shown.map((word) => (
              <SavedWordRow
                key={getWordId(word)}
                word={word}
                locale={locale}
                canSpeak={voices[word.lang] === 'ready'}
                masked={hidden && !revealed.has(getWordId(word))}
                onReveal={() => setRevealed(new Set([...revealed, getWordId(word)]))}
                onDelete={() => void saved.remove(word).then(setProblem)}
              />
            ))}
          </ul>
        )}
      </div>
      {!isEmpty && <SavedWordsExport words={shown} locale={locale} />}
    </>
  );
}
