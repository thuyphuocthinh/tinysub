import { Bookmark } from 'lucide-react';
import { useMemo, useState, type ReactElement } from 'react';
import { getMessages } from '../../domain/i18n';
import {
  getLanguagePack,
  type AppLocale,
  type SessionTranscriptRecord,
  type SubtitleDisplayMode,
  type TinyAsrInputLanguage,
  type TinyAsrLanguageCode,
  type TranscriptCue,
  type TranslationEngine,
  type TranslationTargetLanguage,
} from '../../domain/tinyasr.types';
import { searchCues } from '../../domain/transcript-search';
import { canLookUpWords } from '../../domain/word-lookup';
import { Button } from '../components/button';
import { DisplayModeControl } from '../components/display-mode-control';
import { SearchInput } from '../components/search-input';
import { ExportBar } from './export-bar';
import { PlayerAccessNotice } from './player-access-notice';
import { PracticeCard } from './practice-card';
import type { WordTools } from './cue-card';
import { ReviewWorkspace } from './review-workspace';
import { HistoryNotices } from './session-history';
import { SidePanelHeader, useSyncedWorkspace } from './sidepanel-header';
import { StudioPanel } from './studio/studio-panel';
import { TranscriptViewport, type FilterTab } from './transcript-viewport';
import { usePlayerAccess } from './use-player-access';
import { usePractice } from './use-practice';
import { usePrivateWindow, useSavedWords } from './use-saved-words';
import { useSidePanelTranscript, type SidePanelTranscriptState } from './use-sidepanel-transcript';
import { useTranscriptHistory } from './use-transcript-history';
import { useWordLookup } from './use-word-lookup';

function filterCues(
  cues: readonly TranscriptCue[],
  tab: FilterTab,
  query: string,
): readonly TranscriptCue[] {
  const byTab = tab === 'bookmarks' ? cues.filter((cue) => cue.bookmarked) : cues;
  return searchCues(byTab, query);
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

/** Đã tắt phụ đề thì lấy ngôn ngữ người dùng chọn, nếu họ không để tự đoán. */
function resolveSpokenLang(
  detected: TinyAsrLanguageCode | null,
  chosen: TinyAsrInputLanguage,
): TinyAsrLanguageCode | null {
  return detected ?? (chosen === 'auto' ? null : chosen);
}

function LiveWorkspaceBody(props: {
  readonly session: SidePanelTranscriptState;
  readonly historyCount: number;
  readonly onOpenHistory: () => void;
  readonly onDelete: () => void;
  readonly tools: WordTools | undefined;
}): ReactElement {
  const { session } = props;
  const [query, setQuery] = useState('');
  const [selectedTab, setSelectedTab] = useState<FilterTab>('all');
  const access = usePlayerAccess(session.record.tabId, session.status === 'listening');
  const cues = session.record.cues;
  const hasCues = cues.length > 0;
  // Bộ lọc bị ẩn khi chưa có câu nào, nên không được tiếp tục lọc ngầm.
  const tab = hasCues ? selectedTab : 'all';
  const bookmarkCount = useMemo(() => cues.filter((cue) => cue.bookmarked).length, [cues]);
  const visibleCues = useMemo(() => filterCues(cues, tab, query), [cues, tab, query]);
  const practice = usePractice(session.record.tabId, resolveSpokenLang(session.detectedLang, session.record.lang), visibleCues);
  const practising = practice.target !== null;

  return (
    <>
      {/* Đang luyện thì chỉ còn khung luyện. */}
      {!practising && (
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
      )}
      <PlayerAccessNotice locale={session.locale} access={access} />
      <PracticeCard locale={session.locale} practice={practice} />
      <TranscriptViewport
        session={session}
        cues={visibleCues}
        tab={tab}
        query={hasCues ? query : ''}
        historyCount={props.historyCount}
        onOpenHistory={props.onOpenHistory}
        practising={practising}
        onPractice={practice.start}
        tools={props.tools}
      />
      {hasCues && !practising && (
        <ExportBar cues={cues} title={session.record.title} locale={session.locale} bookmarksOnly={tab === 'bookmarks'} onDelete={props.onDelete} />
      )}
    </>
  );
}

export function SidePanelApp(): ReactElement {
  const session = useSidePanelTranscript();
  const history = useTranscriptHistory(session.record.id);
  const [workspace, setWorkspace] = useSyncedWorkspace();
  const lookup = useWordLookup();
  const saved = useSavedWords();
  const inPrivateWindow = usePrivateWindow();
  const toolsFor = ({ lang, title, isPrivate }: SessionTranscriptRecord): WordTools | undefined => {
    if (!canLookUpWords(lang, session.translateTo, session.locale)) return undefined;
    return { lookup, saving: { store: saved, title, isPrivate: isPrivate || inPrivateWindow } };
  };
  const languageChip = formatLanguageChip(session.detectedLang, session.translateTo, session.translationEngine);

  return (
    <div className="flex h-screen flex-col overflow-x-hidden bg-surface-page text-ink-primary">
      <SidePanelHeader
        locale={session.locale}
        workspace={workspace}
        status={session.status}
        languageChip={languageChip}
        onWorkspaceChange={setWorkspace}
        onToggleLocale={() => void session.toggleLocale()}
      />
      <StudioPanel locale={session.locale} active={workspace === 'studio'} />
      {workspace !== 'studio' && <HistoryNotices locale={session.locale} history={history} />}
      {workspace === 'history' && (
        <ReviewWorkspace
          locale={session.locale}
          history={history}
          saved={saved}
          canSaveWords={canLookUpWords('en', session.translateTo, session.locale)}
          onToggleBookmark={(id) => void session.toggleBookmark(id)}
          toolsFor={toolsFor}
        />
      )}
      {workspace === 'live' && (
        <LiveWorkspaceBody
          session={session}
          historyCount={history.sessions.length}
          onOpenHistory={() => setWorkspace('history')}
          onDelete={() => void history.clearCurrent()}
          tools={toolsFor(session.record)}
        />
      )}
    </div>
  );
}
