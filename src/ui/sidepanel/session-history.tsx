import { ArrowLeft, Bookmark, ExternalLink, History, Search, Trash2, Undo2 } from 'lucide-react';
import { useMemo, useState, type ReactElement } from 'react';
import { getMessages } from '../../domain/i18n';
import type { AppLocale, SessionTranscriptRecord } from '../../domain/tinyasr.types';
import { toVideoUrl } from '../../domain/transcript-history';
import { searchSessions, type SessionMatch } from '../../domain/transcript-search';
import { Button } from '../components/button';
import { EmptyState } from '../components/empty-state';
import { InlineAlert } from '../components/inline-alert';
import { SearchInput } from '../components/search-input';
import { CueCard, WordHint, type WordTools } from './cue-card';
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
  const { cleared, saveFailed, undoClear } = props.history;
  const copy = getMessages(props.locale).history;
  if (!cleared && !saveFailed) return null;
  return (
    <div className="flex flex-col gap-2 border-b border-border-subtle bg-surface-page px-3.5 py-2">
      {saveFailed && <InlineAlert tone="warning">{copy.saveFailed}</InlineAlert>}
      {cleared && (
        <div role="status" className="flex items-center justify-between gap-2 text-xs font-medium text-ink-primary">
          <span>{cleared.scope === 'past' ? copy.sessionDeleted : copy.cleared(cleared.count)}</span>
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
  readonly match: SessionMatch;
  readonly locale: AppLocale;
  readonly onOpen: () => void;
  readonly onDelete: () => void;
}): ReactElement {
  const { locale } = props;
  const { session, cues: matches } = props.match;
  const { history, sidepanel } = getMessages(locale);
  const title = session.title || history.untitled;
  const pinned = session.cues.filter((cue) => cue.bookmarked).length;
  const meta = [formatStartedAt(session.startedAt, locale), sidepanel.cueCount(session.cues.length)];
  if (pinned > 0) meta.push(sidepanel.tabBookmarks(pinned));
  const [example] = matches;
  return (
    <li className="flex items-center gap-1 rounded-xl border border-border-strong bg-surface-card pr-1.5 transition-colors duration-150 hover:border-accent-ring/60">
      <Button
        variant="plain"
        size="none"
        className="min-w-0 flex-1 justify-start rounded-xl py-2.5 pl-3 text-left whitespace-normal"
        onClick={props.onOpen}
      >
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="line-clamp-2 text-[13px] leading-snug font-semibold break-words text-ink-primary">
            {title}
          </span>
          <span className="text-[11px] font-medium text-ink-secondary tabular-nums">
            {meta.join(' · ')}
          </span>
          {example && (
            <span className="mt-1 flex flex-col gap-0.5 border-l-2 border-accent-border pl-2 text-xs leading-snug">
              <span className="font-semibold text-accent-ink tabular-nums">{history.matchCount(matches.length)}</span>
              <span className="line-clamp-2 break-words text-ink-primary">{example.text}</span>
              {example.translatedText && (
                <span className="line-clamp-2 break-words text-ink-secondary">{example.translatedText}</span>
              )}
            </span>
          )}
        </span>
      </Button>
      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={props.onDelete} aria-label={history.deleteSession(title)} title={history.deleteSession(title)}>
        <Trash2 className="h-4 w-4" aria-hidden="true" />
      </Button>
    </li>
  );
}

/** Dòng đầu danh sách: số phiên bên trái, "Xóa tất cả" ở góc phải và bước xác nhận ngay bên dưới. */
function HistoryToolbar(props: {
  readonly locale: AppLocale;
  readonly count: number;
  readonly searching: boolean;
  readonly onClearAll: () => void;
}): ReactElement {
  const copy = getMessages(props.locale).history;
  const [confirming, setConfirming] = useState(false);
  return (
    <>
      <div className="flex min-h-8 items-center justify-between gap-2">
        <h2 className="m-0 text-xs font-medium text-ink-secondary tabular-nums">
          {props.searching ? copy.foundCount(props.count) : copy.savedCount(props.count)}
        </h2>
        {/* Đang tìm thì chỉ thấy vài phiên, dễ hiểu nhầm là chỉ xóa các phiên đó. */}
        {!confirming && !props.searching && (
          <Button variant="ghost" size="sm" className="-mr-1 shrink-0 px-2" onClick={() => setConfirming(true)}>
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{copy.clearAll}</span>
          </Button>
        )}
      </div>
      {confirming && !props.searching && (
        <div role="group" aria-label={copy.clearAll} className="flex flex-col gap-2">
          <InlineAlert tone="warning">{copy.clearAllWarning}</InlineAlert>
          <div className="grid grid-cols-2 gap-2">
            <Button autoFocus variant="secondary" size="sm" onClick={() => setConfirming(false)}>
              {copy.cancel}
            </Button>
            <Button variant="danger" size="sm" onClick={props.onClearAll}>
              {copy.clearAllConfirm}
            </Button>
          </div>
        </div>
      )}
    </>
  );
}

function NoPinnedLines(props: { readonly locale: AppLocale }): ReactElement {
  const copy = getMessages(props.locale).sidepanel;
  return (
    <EmptyState icon={<Bookmark className="h-6 w-6" />} title={copy.emptyBookmarksTitle} description={copy.emptyBookmarksDesc} />
  );
}

/** Hai việc khi ôn lại: chỉ xem câu đã ghim, và mở lại video để nghe. */
function SessionReviewActions(props: {
  readonly session: SessionTranscriptRecord;
  readonly locale: AppLocale;
  readonly onlyPinned: boolean;
  readonly onTogglePinned: () => void;
}): ReactElement {
  const { session, locale, onlyPinned } = props;
  const { history, sidepanel } = getMessages(locale);
  const videoUrl = toVideoUrl(session.videoKey);
  const pinnedCount = session.cues.filter((cue) => cue.bookmarked).length;
  return (
    <div className="mt-1 flex flex-wrap gap-1.5">
      <Button variant={onlyPinned ? 'soft' : 'secondary'} size="sm" className="px-2.5 tabular-nums" aria-pressed={onlyPinned} onClick={props.onTogglePinned}>
        <Bookmark className={onlyPinned ? 'h-3.5 w-3.5 fill-current' : 'h-3.5 w-3.5'} aria-hidden="true" />
        <span>{sidepanel.tabBookmarks(pinnedCount)}</span>
      </Button>
      {videoUrl && (
        <Button variant="secondary" size="sm" className="px-2.5" title={history.reopenHint} onClick={() => void chrome.tabs.create({ url: videoUrl })}>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{history.reopenVideo}</span>
        </Button>
      )}
    </div>
  );
}

function SessionDetail(props: {
  readonly session: SessionTranscriptRecord;
  /** Các câu khớp từ khóa đang tìm; rỗng thì hiện cả phiên. */
  readonly matches: SessionMatch['cues'];
  readonly locale: AppLocale;
  readonly onBack: () => void;
  readonly onDelete: () => void;
  readonly onToggleBookmark: (cueId: string) => void;
  readonly tools: WordTools | undefined;
}): ReactElement {
  const { session, locale, matches, tools } = props;
  const copy = getMessages(locale).history;
  const [showAll, setShowAll] = useState(false);
  const [onlyPinned, setOnlyPinned] = useState(false);
  const filtered = matches.length > 0 && !showAll;
  const found = filtered ? matches : session.cues;
  const cues = onlyPinned ? found.filter((cue) => cue.bookmarked) : found;
  return (
    <>
      <div className="flex flex-col gap-1 border-b border-border-subtle px-3.5 py-2.5">
        <BackButton label={copy.backToList} onClick={props.onBack} />
        <h2 className="m-0 text-[13px] leading-snug font-semibold break-words">
          {session.title || copy.untitled}
        </h2>
        <p className="m-0 text-[11px] text-ink-secondary">{formatStartedAt(session.startedAt, locale)}</p>
        <SessionReviewActions session={session} locale={locale} onlyPinned={onlyPinned} onTogglePinned={() => setOnlyPinned(!onlyPinned)} />
        {filtered && (
          <div className="flex items-center justify-between gap-2">
            <span role="status" className="text-xs font-semibold text-accent-ink tabular-nums">{copy.matchCount(matches.length)}</span>
            <Button variant="soft" size="sm" onClick={() => setShowAll(true)}>{copy.showAllLines}</Button>
          </div>
        )}
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-3.5 py-3">
        {cues.length === 0 && <NoPinnedLines locale={locale} />}
        {cues.length > 0 && <WordHint locale={locale} tools={tools} />}
        {cues.map((cue) => (
          <CueCard key={cue.id} cue={cue} locale={locale} onToggleBookmark={props.onToggleBookmark} tools={tools} />
        ))}
      </div>
      <ExportBar cues={session.cues} title={session.title} locale={locale} bookmarksOnly={onlyPinned} showShortcutHint={false} onDelete={props.onDelete} />
    </>
  );
}

/** Danh sách phiên kèm ô tìm; khi tìm thì mỗi phiên hiện số câu khớp và một câu ví dụ. */
function SessionList(props: {
  readonly locale: AppLocale;
  readonly history: TranscriptHistoryState;
  readonly switcher: ReactElement | null;
  readonly query: string;
  readonly matches: readonly SessionMatch[];
  readonly onQueryChange: (query: string) => void;
  readonly onOpen: (sessionId: string) => void;
}): ReactElement {
  const { locale, history, matches, query } = props;
  const { history: copy, sidepanel } = getMessages(locale);
  const count = matches.length;
  const searching = query.trim() !== '';
  return (
    <>
      <div className="flex flex-col gap-2 border-b border-border-subtle px-3.5 py-2.5">
        {props.switcher}
        <SearchInput name="history-search" value={query} onChange={props.onQueryChange} placeholder={copy.searchPlaceholder} clearLabel={sidepanel.clearSearchLabel} />
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-3.5 py-2.5">
        {count === 0 && (
          <EmptyState icon={<Search className="h-6 w-6" />} title={sidepanel.emptySearchTitle} description={sidepanel.emptySearchDesc} />
        )}
        {count > 0 && (
          <>
            <HistoryToolbar locale={locale} count={count} searching={searching} onClearAll={() => void history.clearAll()} />
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {matches.map((match) => (
                <SessionRow
                  key={match.session.id}
                  match={match}
                  locale={locale}
                  onOpen={() => props.onOpen(match.session.id)}
                  onDelete={() => void history.deleteSession(match.session.id)}
                />
              ))}
            </ul>
          </>
        )}
      </div>
    </>
  );
}

export function SessionHistoryView(props: {
  readonly locale: AppLocale;
  readonly history: TranscriptHistoryState;
  readonly onToggleBookmark: (cueId: string) => void;
  readonly switcher: ReactElement | null;
  /** Mỗi phiên một thứ tiếng, nên phải hỏi riêng cho từng phiên. */
  readonly toolsFor: (session: SessionTranscriptRecord) => WordTools | undefined;
}): ReactElement {
  const { locale, history } = props;
  const [openedId, setOpenedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const matches = useMemo(() => searchSessions(history.sessions, query), [history.sessions, query]);
  const opened = matches.find((item) => item.session.id === openedId);
  if (opened) {
    return (
      <SessionDetail
        session={opened.session}
        matches={opened.cues}
        locale={locale}
        onBack={() => setOpenedId(null)}
        onDelete={() => {
          setOpenedId(null);
          void history.deleteSession(opened.session.id);
        }}
        onToggleBookmark={props.onToggleBookmark}
        tools={props.toolsFor(opened.session)}
      />
    );
  }
  if (history.sessions.length === 0) {
    const copy = getMessages(locale).history;
    return (
      <div className="flex min-h-0 flex-1 flex-col px-3.5 py-2.5">
        {props.switcher}
        <EmptyState icon={<History className="h-6 w-6" />} title={copy.emptyTitle} description={copy.emptyDesc} />
      </div>
    );
  }
  return (
    <SessionList locale={locale} history={history} switcher={props.switcher} query={query} matches={matches} onQueryChange={setQuery} onOpen={setOpenedId} />
  );
}
