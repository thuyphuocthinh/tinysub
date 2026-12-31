import { Bookmark } from 'lucide-react';
import { useMemo, useState, type ReactElement } from 'react';
import { getMessages } from '../../domain/i18n';
import {
  getLanguagePack,
  type AppLocale,
  type SubtitleDisplayMode,
  type TinyAsrLanguageCode,
  type TranscriptCue,
  type TranslationEngine,
  type TranslationTargetLanguage,
} from '../../domain/tinyasr.types';
import { Button } from '../components/button';
import { DisplayModeControl } from '../components/display-mode-control';
import { SearchInput } from '../components/search-input';
import { ExportBar } from './export-bar';
import { HistoryNotices, SessionHistoryView } from './session-history';
import { SidePanelHeader, useSyncedWorkspace } from './sidepanel-header';
import { StudioPanel } from './studio/studio-panel';
import { TranscriptViewport, type FilterTab } from './transcript-viewport';
import { useSidePanelTranscript, type SidePanelTranscriptState } from './use-sidepanel-transcript';
import { useTranscriptHistory } from './use-transcript-history';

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

interface SidePanelFiltersProps {
  readonly locale: AppLocale;
  readonly query: string;
  readonly tab: FilterTab;
  readonly hasCues: boolean;
  readonly bookmarkCount: number;
  readonly displayMode: SubtitleDisplayMode;
  readonly bilingual: boolean;
  readonly onQueryChange: (value: string) => void;
  readonly onTabChange: (tab: FilterTab) => void;
  readonly onDisplayModeChange: (mode: SubtitleDisplayMode) => void;
}

/** Tối đa hai hàng để dành chỗ cho lịch sử; chưa có câu nào thì ẩn phần tìm kiếm. */
function SidePanelFilters(props: SidePanelFiltersProps): ReactElement {
  const copy = getMessages(props.locale).sidepanel;
  const onlyBookmarks = props.tab === 'bookmarks';
  return (
    <div className="flex flex-col gap-2 border-b border-border-subtle bg-surface-page px-3.5 py-2.5">
      {props.hasCues && (
        <div className="flex items-center gap-2">
          <SearchInput name="transcript-search" className="min-w-0 flex-1" value={props.query} onChange={props.onQueryChange} placeholder={copy.searchPlaceholder} clearLabel={copy.clearSearchLabel} />
          <Button
            variant={onlyBookmarks ? 'soft' : 'secondary'}
            size="sm"
            className="h-9 shrink-0 px-2.5 tabular-nums"
            aria-pressed={onlyBookmarks}
            onClick={() => props.onTabChange(onlyBookmarks ? 'all' : 'bookmarks')}
          >
            <Bookmark className={onlyBookmarks ? 'h-3.5 w-3.5 fill-current' : 'h-3.5 w-3.5'} aria-hidden="true" />
            <span>{copy.tabBookmarks(props.bookmarkCount)}</span>
          </Button>
        </div>
      )}
      <DisplayModeControl locale={props.locale} value={props.displayMode} bilingual={props.bilingual} compact onChange={props.onDisplayModeChange} />
    </div>
  );
}

function LiveWorkspaceBody(props: {
  readonly session: SidePanelTranscriptState;
  readonly historyCount: number;
  readonly onOpenHistory: () => void;
}): ReactElement {
  const { session } = props;
  const [query, setQuery] = useState('');
  const [selectedTab, setSelectedTab] = useState<FilterTab>('all');
  const cues = session.record.cues;
  const hasCues = cues.length > 0;
  // Bộ lọc bị ẩn khi chưa có câu nào, nên không được tiếp tục lọc ngầm.
  const tab = hasCues ? selectedTab : 'all';
  const bookmarkCount = useMemo(() => cues.filter((cue) => cue.bookmarked).length, [cues]);
  const visibleCues = useMemo(() => filterCues(cues, tab, query), [cues, tab, query]);

  return (
    <>
      <SidePanelFilters
        locale={session.locale}
        query={query}
        tab={tab}
        hasCues={hasCues}
        bookmarkCount={bookmarkCount}
        displayMode={session.displayMode}
        bilingual={session.translateTo !== 'off'}
        onQueryChange={setQuery}
        onTabChange={setSelectedTab}
        onDisplayModeChange={(mode) => void session.setDisplayMode(mode)}
      />
      <TranscriptViewport
        session={session}
        cues={visibleCues}
        tab={tab}
        query={hasCues ? query : ''}
        historyCount={props.historyCount}
        onOpenHistory={props.onOpenHistory}
      />
      {hasCues && (
        <ExportBar cues={cues} title={session.record.title} locale={session.locale} bookmarksOnly={tab === 'bookmarks'} />
      )}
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
