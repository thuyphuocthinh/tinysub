import { ArrowLeft, ChevronRight, History, Trash2, Undo2 } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { getMessages } from '../../domain/i18n';
import type { AppLocale, SessionTranscriptRecord } from '../../domain/tinyasr.types';
import { Button } from '../components/button';
import { EmptyState } from '../components/empty-state';
import { InlineAlert } from '../components/inline-alert';
import { CueCard } from './cue-card';
import { ExportBar } from './export-bar';
import type { TranscriptHistoryState } from './use-transcript-history';

function formatStartedAt(startedAt: number, locale: AppLocale): string {
  const format = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
  return format.format(startedAt);
}

/** Thông báo của lịch sử: lưu không được, và nút Hoàn tác sau khi xoá. */
export function HistoryNotices(props: {
  readonly locale: AppLocale;
  readonly history: TranscriptHistoryState;
}): ReactElement | null {
  const { clearedCount, saveFailed, undoClear } = props.history;
  const copy = getMessages(props.locale).history;
  if (clearedCount === null && !saveFailed) return null;
  return (
    <div className="flex flex-col gap-2 border-b border-border-subtle bg-surface-page px-3.5 py-2">
      {saveFailed && <InlineAlert tone="warning">{copy.saveFailed}</InlineAlert>}
      {clearedCount !== null && (
        <div role="status" className="flex items-center justify-between gap-2 text-xs font-medium text-ink-primary">
          <span>{copy.cleared(clearedCount)}</span>
          <Button variant="soft" size="sm" onClick={() => void undoClear()}>
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{copy.undo}</span>
          </Button>
        </div>
      )}
    </div>
  );
}

function BackButton(props: {
  readonly label: string;
  readonly onClick: () => void;
}): ReactElement {
  return (
    <Button autoFocus variant="ghost" size="sm" className="-ml-2 self-start px-2" onClick={props.onClick}>
      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{props.label}</span>
    </Button>
  );
}

function SessionRow(props: {
  readonly session: SessionTranscriptRecord;
  readonly locale: AppLocale;
  readonly onOpen: () => void;
}): ReactElement {
  const { session, locale } = props;
  const { history, sidepanel } = getMessages(locale);
  const pinned = session.cues.filter((cue) => cue.bookmarked).length;
  const meta = [formatStartedAt(session.startedAt, locale), sidepanel.cueCount(session.cues.length)];
  if (pinned > 0) meta.push(sidepanel.tabBookmarks(pinned));
  return (
    <li>
      <Button
        variant="secondary"
        size="none"
        fullWidth
        className="justify-between gap-2 rounded-xl px-3 py-2.5 text-left whitespace-normal"
        onClick={props.onOpen}
      >
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="line-clamp-2 text-[13px] leading-snug break-words">
            {session.title || history.untitled}
          </span>
          <span className="text-[11px] font-medium text-ink-secondary tabular-nums">
            {meta.join(' · ')}
          </span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
      </Button>
    </li>
  );
}

function ClearAllControl(props: {
  readonly locale: AppLocale;
  readonly onConfirm: () => void;
}): ReactElement {
  const copy = getMessages(props.locale).history;
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <Button variant="secondary" size="sm" onClick={() => setConfirming(true)}>
        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{copy.clearAll}</span>
      </Button>
    );
  }
  const confirm = (): void => {
    setConfirming(false);
    props.onConfirm();
  };
  return (
    <div role="group" aria-label={copy.clearAll} className="flex flex-col gap-2">
      <InlineAlert tone="warning">{copy.clearAllWarning}</InlineAlert>
      <div className="grid grid-cols-2 gap-2">
        <Button autoFocus variant="secondary" size="sm" onClick={() => setConfirming(false)}>
          {copy.cancel}
        </Button>
        <Button variant="danger" size="sm" onClick={confirm}>
          {copy.clearAllConfirm}
        </Button>
      </div>
    </div>
  );
}

function SessionDetail(props: {
  readonly session: SessionTranscriptRecord;
  readonly locale: AppLocale;
  readonly onBack: () => void;
  readonly onToggleBookmark: (cueId: string) => void;
}): ReactElement {
  const { session, locale } = props;
  const copy = getMessages(locale).history;
  return (
    <>
      <div className="flex flex-col gap-1 border-b border-border-subtle px-3.5 py-2.5">
        <BackButton label={copy.backToList} onClick={props.onBack} />
        <h2 className="m-0 text-[13px] leading-snug font-semibold break-words">
          {session.title || copy.untitled}
        </h2>
        <p className="m-0 text-[11px] text-ink-secondary">{formatStartedAt(session.startedAt, locale)}</p>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-3.5 py-3">
        {session.cues.map((cue) => (
          <CueCard key={cue.id} cue={cue} locale={locale} displayMode="both" onToggleBookmark={props.onToggleBookmark} />
        ))}
      </div>
      <ExportBar cues={session.cues} title={session.title} locale={locale} bookmarksOnly={false} showShortcutHint={false} />
    </>
  );
}

export function SessionHistoryView(props: {
  readonly locale: AppLocale;
  readonly history: TranscriptHistoryState;
  readonly hasCurrentCues: boolean;
  readonly onBack: () => void;
  readonly onToggleBookmark: (cueId: string) => void;
}): ReactElement {
  const { locale, history } = props;
  const [openedId, setOpenedId] = useState<string | null>(null);
  const copy = getMessages(locale).history;
  const opened = history.sessions.find((item) => item.id === openedId);
  if (opened) {
    return <SessionDetail session={opened} locale={locale} onBack={() => setOpenedId(null)} onToggleBookmark={props.onToggleBookmark} />;
  }

  const isEmpty = history.sessions.length === 0;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-3.5 py-2.5">
      <BackButton label={copy.backToLive} onClick={props.onBack} />
      <h2 className="m-0 text-[13px] font-semibold">{copy.title}</h2>
      {isEmpty && (
        <EmptyState icon={<History className="h-6 w-6" />} title={copy.emptyTitle} description={copy.emptyDesc} />
      )}
      {!isEmpty && (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {history.sessions.map((item) => (
            <SessionRow key={item.id} session={item} locale={locale} onOpen={() => setOpenedId(item.id)} />
          ))}
        </ul>
      )}
      {(!isEmpty || props.hasCurrentCues) && (
        <ClearAllControl locale={locale} onConfirm={() => void history.clearAll()} />
      )}
    </div>
  );
}
