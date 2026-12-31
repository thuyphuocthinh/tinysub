import { ArrowDown, Bookmark, Captions, Download, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { getMessages, type AppMessages } from '../../domain/i18n';
import {
  getLanguagePack,
  isRunningStatus,
  type AppLocale,
  type SubtitleDisplayMode,
  type SubtitleSessionStatus,
  type TinyAsrLanguageCode,
  type TranscriptCue,
  type TranslationEngine,
  type TranslationState,
  type TranslationTargetLanguage,
} from '../../domain/tinyasr.types';
import { resolveEffectiveDisplayMode } from '../../domain/translation-policy';
import { Button } from '../components/button';
import { DisplayModeControl } from '../components/display-mode-control';
import { EmptyState } from '../components/empty-state';
import { InlineAlert } from '../components/inline-alert';
import { SearchInput } from '../components/search-input';
import { SegmentedGroup, type SegmentedOption } from '../components/segmented-group';
import { HiddenSubtitlesNotice } from '../components/hidden-subtitles-notice';
import { WaitingSpeechNotice } from '../components/waiting-speech-notice';
import { CueCard, LivePreviewBubble } from './cue-card';
import { ExportBar } from './export-bar';
import { HistoryNotices, SessionHistoryView } from './session-history';
import { SidePanelHeader, useSyncedWorkspace } from './sidepanel-header';
import { StudioPanel } from './studio/studio-panel';
import { useSidePanelTranscript } from './use-sidepanel-transcript';
import { useTranscriptHistory } from './use-transcript-history';

type FilterTab = 'all' | 'bookmarks';
type EmptyVariant = 'search' | 'bookmarks' | 'idle';

function filterCues(
  cues: readonly TranscriptCue[],
  tab: FilterTab,
  query: string,
): readonly TranscriptCue[] {
  const byTab = tab === 'bookmarks' ? cues.filter((cue) => cue.bookmarked) : cues;
  const normalized = query.trim().toLowerCase();
  if (!normalized) return byTab;
  return byTab.filter((cue) => {
    const inOriginal = cue.text.toLowerCase().includes(normalized);
    const inTranslation = cue.translatedText?.toLowerCase().includes(normalized) ?? false;
    return inOriginal || inTranslation;
  });
}

function renderEmptyIcon(variant: EmptyVariant): ReactElement {
  if (variant === 'search') return <Search className="h-6 w-6" />;
  if (variant === 'bookmarks') return <Bookmark className="h-6 w-6" />;
  return <Captions className="h-6 w-6" />;
}

function resolveEmptyCopy(
  copy: AppMessages['sidepanel'],
  query: string,
  tab: FilterTab,
): { readonly variant: EmptyVariant; readonly title: string; readonly description: string } {
  if (query.trim()) return { variant: 'search', title: copy.emptySearchTitle, description: copy.emptySearchDesc };
  if (tab === 'bookmarks') return { variant: 'bookmarks', title: copy.emptyBookmarksTitle, description: copy.emptyBookmarksDesc };
  return { variant: 'idle', title: copy.emptyIdleTitle, description: copy.emptyIdleDesc };
}

function formatLanguageChip(
  detectedLang: TinyAsrLanguageCode | null,
  translateTo: TranslationTargetLanguage,
  engine: TranslationEngine,
): string | null {
  if (!detectedLang) return null;
  const sourceBadge = getLanguagePack(detectedLang).badge;
  if (translateTo === 'off' || translateTo === detectedLang) return sourceBadge;
  const pairLabel = `${sourceBadge} → ${getLanguagePack(translateTo).badge}`;
  return engine === 'nano' ? `${pairLabel} · AI` : pairLabel;
}

function SidePanelFilters(props: {
  readonly locale: AppLocale;
  readonly copy: AppMessages['sidepanel'];
  readonly query: string;
  readonly tab: FilterTab;
  readonly totalCount: number;
  readonly bookmarkCount: number;
  readonly displayMode: SubtitleDisplayMode;
  readonly bilingual: boolean;
  readonly onQueryChange: (value: string) => void;
  readonly onTabChange: (tab: FilterTab) => void;
  readonly onDisplayModeChange: (mode: SubtitleDisplayMode) => void;
}): ReactElement {
  const options: readonly SegmentedOption<FilterTab>[] = [
    { value: 'all', label: props.copy.tabAll(props.totalCount) },
    { value: 'bookmarks', label: props.copy.tabBookmarks(props.bookmarkCount) },
  ];

  return (
    <div className="flex flex-col gap-2.5 border-b border-border-subtle bg-surface-page px-3.5 py-2.5">
      <SearchInput name="transcript-search" value={props.query} onChange={props.onQueryChange} placeholder={props.copy.searchPlaceholder} clearLabel={props.copy.clearSearchLabel} />
      <SegmentedGroup label={props.copy.filterLabel} options={options} value={props.tab} onChange={props.onTabChange} />
      <DisplayModeControl locale={props.locale} value={props.displayMode} bilingual={props.bilingual} compact onChange={props.onDisplayModeChange} />
    </div>
  );
}

function TranslationBanner(props: {
  readonly copy: AppMessages['popup'];
  readonly state: TranslationState;
  readonly downloading: boolean;
  readonly detectedLang: TinyAsrLanguageCode | null;
  readonly onDownload: () => void;
}): ReactElement | null {
  if (props.downloading) {
    return <InlineAlert tone="loading">{props.copy.loadingCopy}</InlineAlert>;
  }
  if (props.state === 'needs_download' && props.detectedLang) {
    return (
      <Button
        variant="soft"
        size="sm"
        fullWidth
        className="h-auto min-h-9 shrink-0 px-3.5 py-2 text-left leading-snug whitespace-normal"
        onClick={props.onDownload}
      >
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          {props.copy.downloadPackFor(getLanguagePack(props.detectedLang).label)}
        </span>
      </Button>
    );
  }
  if (props.state === 'unavailable') {
    return <InlineAlert tone="warning">{props.copy.translationUnavailable}</InlineAlert>;
  }
  return null;
}

function ErrorBanner(props: {
  readonly message: string;
  readonly dismissLabel: string;
  readonly onClose: () => void;
}): ReactElement {
  return (
    <div className="flex items-center gap-1.5">
      <InlineAlert tone="error" className="flex-1">{props.message}</InlineAlert>
      <Button variant="ghost" size="icon" aria-label={props.dismissLabel} onClick={props.onClose}>
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </Button>
    </div>
  );
}

interface TranscriptViewportProps {
  readonly locale: AppLocale;
  readonly displayMode: SubtitleDisplayMode;
  readonly cues: readonly TranscriptCue[];
  readonly totalCount: number;
  readonly status: SubtitleSessionStatus;
  readonly detectedLang: TinyAsrLanguageCode | null;
  readonly translationState: TranslationState;
  readonly downloadingPack: boolean;
  readonly tab: FilterTab;
  readonly query: string;
  readonly liveLine: string;
  readonly liveTranslatedLine: string;
  readonly historyCount: number;
  readonly onOpenHistory: () => void;
  readonly actionError: string | null;
  readonly onClearError: () => void;
  readonly onShowSubtitles: () => void;
  readonly onDownloadPack: () => void;
  readonly onSeek: (cue: TranscriptCue) => void;
  readonly onToggleBookmark: (cueId: string) => void;
}

/** Nằm ngoài danh sách tự cuộn để không bị trôi khỏi tầm nhìn. */
function SessionNotices(props: TranscriptViewportProps): ReactElement {
  const messages = getMessages(props.locale);
  return (
    <div className="flex flex-col gap-2 px-3.5 pt-3 empty:hidden">
      {props.actionError && (
        <ErrorBanner message={props.actionError} dismissLabel={messages.sidepanel.dismissNoticeLabel} onClose={props.onClearError} />
      )}
      <TranslationBanner copy={messages.popup} state={props.translationState} downloading={props.downloadingPack} detectedLang={props.detectedLang} onDownload={props.onDownloadPack} />
      {props.status === 'loading' && props.totalCount === 0 && (
        <InlineAlert tone="loading">{messages.popup.loadingCopy}</InlineAlert>
      )}
      {props.displayMode === 'hidden' && isRunningStatus(props.status) && (
        <HiddenSubtitlesNotice locale={props.locale} onShow={props.onShowSubtitles} />
      )}
      {props.status === 'detecting' && <WaitingSpeechNotice locale={props.locale} />}
    </div>
  );
}

function TranscriptViewport(props: TranscriptViewportProps): ReactElement {
  const [autoScroll, setAutoScroll] = useState(true);
  const listRef = useRef<HTMLDivElement>(null);
  const messages = getMessages(props.locale);

  useEffect(() => {
    if (!autoScroll || !listRef.current) return;
    listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [props.cues.length, props.liveLine, props.liveTranslatedLine, autoScroll]);

  const handleScroll = (): void => {
    const el = listRef.current;
    if (!el) return;
    setAutoScroll(el.scrollHeight - el.scrollTop - el.clientHeight < 48);
  };

  const empty = resolveEmptyCopy(messages.sidepanel, props.query, props.tab);
  const isWaiting =
    props.totalCount === 0 && (props.status === 'loading' || props.status === 'detecting');
  const offerHistory = empty.variant === 'idle' && props.historyCount > 0;
  const showLive = Boolean(props.liveLine && props.tab === 'all' && !props.query.trim());

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <SessionNotices {...props} />
      <div ref={listRef} onScroll={handleScroll} className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-3.5 py-3">
        {props.cues.length === 0 && !isWaiting && (
          <EmptyState
            icon={renderEmptyIcon(empty.variant)}
            title={empty.title}
            description={empty.description}
            action={offerHistory && (
              <Button variant="soft" size="sm" className="mt-2" onClick={props.onOpenHistory}>
                {messages.history.openCount(props.historyCount)}
              </Button>
            )}
          />
        )}
        {props.cues.map((cue) => (
          <CueCard key={cue.id} cue={cue} locale={props.locale} displayMode={props.displayMode} onSeek={props.onSeek} onToggleBookmark={props.onToggleBookmark} />
        ))}
        {showLive && <LivePreviewBubble liveLine={props.liveLine} translatedLine={props.liveTranslatedLine} displayMode={props.displayMode} />}
      </div>
      {!autoScroll && props.cues.length > 0 && (
        <Button variant="primary" size="sm" onClick={() => setAutoScroll(true)} className="absolute right-4 bottom-3 shadow-md">
          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{messages.sidepanel.latestButton}</span>
        </Button>
      )}
    </div>
  );
}

function LiveWorkspaceBody(props: {
  readonly session: ReturnType<typeof useSidePanelTranscript>;
  readonly historyCount: number;
  readonly onOpenHistory: () => void;
}): ReactElement {
  const { session } = props;
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<FilterTab>('all');
  const cues = session.record.cues;
  const copy = getMessages(session.locale).sidepanel;

  const bilingual = session.translateTo !== 'off';
  const effectiveDisplayMode = resolveEffectiveDisplayMode(session.displayMode, session.translateTo);
  const bookmarkCount = useMemo(() => cues.filter((cue) => cue.bookmarked).length, [cues]);
  const visibleCues = useMemo(() => filterCues(cues, tab, query), [cues, tab, query]);

  return (
    <>
      <SidePanelFilters
        locale={session.locale}
        copy={copy}
        query={query}
        tab={tab}
        totalCount={cues.length}
        bookmarkCount={bookmarkCount}
        displayMode={session.displayMode}
        bilingual={bilingual}
        onQueryChange={setQuery}
        onTabChange={setTab}
        onDisplayModeChange={(mode) => void session.setDisplayMode(mode)}
      />
      <TranscriptViewport
        locale={session.locale}
        displayMode={effectiveDisplayMode}
        cues={visibleCues}
        totalCount={cues.length}
        status={session.status}
        detectedLang={session.detectedLang}
        translationState={session.translationState}
        downloadingPack={session.downloadingPack}
        tab={tab}
        query={query}
        liveLine={session.liveLine}
        liveTranslatedLine={session.liveTranslatedLine}
        historyCount={props.historyCount}
        onOpenHistory={props.onOpenHistory}
        actionError={session.actionError}
        onClearError={session.clearError}
        onShowSubtitles={() => void session.setDisplayMode('both')}
        onDownloadPack={() => void session.downloadTranslationPack()}
        onSeek={(item) => void session.seekToCue(item)}
        onToggleBookmark={(id) => void session.toggleBookmark(id)}
      />
      <ExportBar cues={cues} title={session.record.title} locale={session.locale} bookmarksOnly={tab === 'bookmarks'} />
    </>
  );
}

export function SidePanelApp(): ReactElement {
  const session = useSidePanelTranscript();
  const history = useTranscriptHistory(session.record.id);
  const [workspace, setWorkspace] = useSyncedWorkspace();
  const [historyOpen, setHistoryOpen] = useState(false);
  const hasCues = session.record.cues.length > 0;
  const isLive = workspace === 'live';
  const languageChip = formatLanguageChip(session.detectedLang, session.translateTo, session.translationEngine);

  return (
    <div className="flex h-screen flex-col overflow-x-hidden bg-surface-page text-ink-primary">
      <SidePanelHeader
        locale={session.locale}
        workspace={workspace}
        status={session.status}
        languageChip={languageChip}
        hasCues={hasCues}
        historyOpen={historyOpen}
        onToggleHistory={() => setHistoryOpen((open) => !open)}
        onWorkspaceChange={setWorkspace}
        onToggleLocale={() => void session.toggleLocale()}
        onClear={() => void history.clearCurrent()}
      />
      {workspace === 'studio' && <StudioPanel locale={session.locale} />}
      {isLive && <HistoryNotices locale={session.locale} history={history} />}
      {isLive && historyOpen && (
        <SessionHistoryView
          locale={session.locale}
          history={history}
          hasCurrentCues={hasCues}
          onBack={() => setHistoryOpen(false)}
          onToggleBookmark={(id) => void session.toggleBookmark(id)}
        />
      )}
      {isLive && !historyOpen && (
        <LiveWorkspaceBody session={session} historyCount={history.sessions.length} onOpenHistory={() => setHistoryOpen(true)} />
      )}
    </div>
  );
}
