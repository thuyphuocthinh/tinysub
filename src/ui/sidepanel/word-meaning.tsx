import { Download, VolumeX, X } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { getMessages, type AppMessages } from '../../domain/i18n';
import type { AppLocale, TranscriptCue } from '../../domain/tinyasr.types';
import type { LookupLanguage, WordEntry, WordSense } from '../../domain/word-lookup';
import { Button } from '../components/button';
import { cn } from '../lib/cn';
import { SpeakButton, useVoiceState } from './speak-button';
import { useWordPopup } from './use-word-popup';
import { listSenses, type MeaningState, type OpenWord } from './word-lookup';
import { WordSaveBar, type WordSaving } from './word-save';

const FIRST_SENSES = 3;

interface DictionarySource {
  readonly name: string;
  readonly page: string;
  /** Tiếng dùng để giải nghĩa trong từ điển đó. */
  readonly glossLang: 'vi' | 'en';
}

const SOURCES: Readonly<Record<LookupLanguage, DictionarySource>> = {
  en: { name: 'Wiktionary', page: 'https://vi.wiktionary.org/', glossLang: 'vi' },
  ja: { name: 'JMdict, EDRDG', page: 'https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project', glossLang: 'en' },
};

function MeaningInLine(props: {
  readonly meaning: MeaningState;
  readonly copy: AppMessages['words'];
  readonly onDownload: () => void;
}): ReactElement | null {
  const { meaning, copy, onDownload } = props;
  if (meaning.state === 'unavailable') return null;
  if (meaning.state === 'needs_download' || meaning.state === 'download_failed') {
    return (
      <div className="flex flex-col items-start gap-1">
        {meaning.state === 'download_failed' && <p className="m-0 text-xs text-danger-ink">{copy.downloadFailed}</p>}
        <Button variant="soft" size="sm" className="h-auto min-h-8 py-1 text-left whitespace-normal" onClick={onDownload}>
          <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{copy.downloadPack}</span>
        </Button>
      </div>
    );
  }
  if (meaning.state !== 'ready') {
    return <p className="m-0 text-xs text-ink-muted">{meaning.state === 'downloading' ? copy.downloading : copy.searching}</p>;
  }
  if (!meaning.text) return null;
  return (
    <div>
      <p className="m-0 text-[11px] font-medium text-ink-secondary">{copy.inThisLine}</p>
      <p lang="vi" className="m-0 text-[15px] leading-snug font-semibold text-accent-ink">{meaning.text}</p>
      <p className="m-0 text-[11px] text-ink-muted">{copy.guessNote}</p>
    </div>
  );
}

function SenseList(props: {
  readonly senses: readonly WordSense[];
  readonly glossLang: DictionarySource['glossLang'];
  readonly copy: AppMessages['words'];
}): ReactElement {
  const { senses, glossLang, copy } = props;
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? senses : senses.slice(0, FIRST_SENSES);
  return (
    <div className="flex flex-col items-start gap-1">
      <p className="m-0 text-[11px] font-medium text-ink-secondary">{glossLang === 'en' ? copy.englishMeanings : copy.otherMeanings}</p>
      <ul className="m-0 flex list-none flex-col gap-1 p-0 text-xs leading-snug text-ink-primary">
        {shown.map(({ pos, gloss }) => (
          <li key={`${pos}-${gloss}`}>
            {copy.kinds[pos] && <span className="mr-1 text-ink-muted">({copy.kinds[pos]})</span>}
            <span lang={glossLang}>{gloss}</span>
          </li>
        ))}
      </ul>
      {shown.length < senses.length && (
        <Button variant="ghost" size="none" className="-ml-1.5 h-7 px-1.5 text-[11px]" onClick={() => setShowAll(true)}>
          {copy.showMore}
        </Button>
      )}
    </div>
  );
}

function SourceLink({ lang, copy }: { readonly lang: LookupLanguage; readonly copy: AppMessages['words'] }): ReactElement {
  const { name, page } = SOURCES[lang];
  return (
    <a href={page} target="_blank" rel="noreferrer" title="CC BY-SA 4.0" className="self-start text-[10px] text-ink-muted underline underline-offset-2">
      {`${copy.source(name)} (CC BY-SA 4.0)`}
    </a>
  );
}

/** Chữ trong câu, rồi từ gốc và cách đọc khi chúng khác với chữ đó. */
function WordTitle({ word, entry }: { readonly word: OpenWord; readonly entry: WordEntry | null | undefined }): ReactElement {
  const headword = entry && entry.headword !== word.piece.text.toLowerCase() ? entry.headword : null;
  return (
    <p lang={word.lang} className={cn('m-0 min-w-0 font-bold break-words text-ink-primary', word.lang === 'ja' ? 'text-[15px]' : 'text-[13px]')}>
      {word.piece.text}
      {headword && <span className="font-medium text-ink-secondary">{` → ${headword}`}</span>}
      {entry?.reading && <span className="ml-2 text-[13px] font-medium whitespace-nowrap text-accent-ink">{entry.reading}</span>}
    </p>
  );
}

/** Từ tiếng Nhật đọc theo từ gốc và kana; từ tiếng Anh đọc đúng dạng trong câu. */
function chooseSpoken({ lang, piece, entry }: OpenWord): string {
  if (lang === 'en' || !entry) return piece.text;
  return entry.reading ?? entry.headword;
}

/** Từ và nút phát âm; máy thiếu giọng tiếng Nhật thì nút loa chỉ cách cài thay vì im lặng. */
function WordHeader({ word, locale }: { readonly word: OpenWord; readonly locale: AppLocale }): ReactElement {
  const copy = getMessages(locale).words;
  const voice = useVoiceState(word.lang);
  const [showHelp, setShowHelp] = useState(false);
  const lacksVoice = word.lang === 'ja' && voice === 'missing';
  return (
    <div className="shrink-0 pt-1 pr-10 pl-3">
      <div className="flex min-h-8 items-center gap-1">
        <WordTitle word={word} entry={word.entry} />
        {voice === 'ready' && <SpeakButton word={word.piece.text} spoken={chooseSpoken(word)} lang={word.lang} locale={locale} />}
        {lacksVoice && (
          <Button
            variant="ghost"
            size="icon"
            className="text-ink-muted"
            aria-label={copy.speakUnavailable}
            title={copy.speakUnavailable}
            aria-expanded={showHelp}
            onClick={() => setShowHelp(!showHelp)}
          >
            <VolumeX className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}
      </div>
      {lacksVoice && showHelp && <p role="status" className="m-0 pb-2 text-xs leading-snug text-ink-secondary">{copy.installVoice}</p>}
    </div>
  );
}

/** Khung nghĩa nổi cạnh từ, không đẩy các câu khác xuống. */
export function WordMeaning(props: {
  readonly word: OpenWord;
  readonly cue: TranscriptCue;
  readonly saving: WordSaving;
  readonly locale: AppLocale;
  readonly onDownload: () => void;
  readonly onClose: () => void;
}): ReactElement {
  const { word, locale } = props;
  const copy = getMessages(locale).words;
  const popup = useWordPopup(word.anchor, props.onClose);
  const { entry, meaning } = word;
  const senses = listSenses(word);
  const settled = entry !== undefined && meaning.state !== 'searching';
  const hasMeaning = meaning.state === 'ready' && meaning.text !== null;
  const canDownload = meaning.state !== 'ready' && meaning.state !== 'unavailable';

  return (
    <div
      ref={popup}
      popover="manual"
      role="dialog"
      aria-label={word.piece.text}
      className="fixed inset-auto m-0 flex flex-col overflow-hidden rounded-xl border border-border-strong bg-surface-elevated p-0 text-ink-primary shadow-lg"
    >
      <WordHeader word={word} locale={locale} />
      <Button variant="ghost" size="icon" className="absolute top-1 right-1" aria-label={copy.close} title={copy.close} onClick={props.onClose}>
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </Button>
      <div className="flex min-h-0 flex-col gap-2 overflow-y-auto overscroll-contain px-3 pb-3">
        <div role="status" className="empty:hidden">
          <MeaningInLine meaning={meaning} copy={copy} onDownload={props.onDownload} />
          {settled && !hasMeaning && !canDownload && senses.length === 0 && (
            <p className="m-0 text-xs text-ink-secondary">{copy.nothingFound}</p>
          )}
        </div>
        {senses.length > 0 && (
          <>
            <SenseList senses={senses} glossLang={SOURCES[word.lang].glossLang} copy={copy} />
            <SourceLink lang={word.lang} copy={copy} />
          </>
        )}
      </div>
      <WordSaveBar word={word} cue={props.cue} saving={props.saving} locale={locale} />
    </div>
  );
}
