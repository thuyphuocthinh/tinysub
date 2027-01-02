import { Bookmark } from 'lucide-react';
import { useMemo, useState, type ReactElement } from 'react';
import { getMessages } from '../../domain/i18n';
import {
  getLanguagePack,
  type SessionTranscriptRecord,
  type TinyAsrInputLanguage,
  type TinyAsrLanguageCode,
  type TranscriptCue,
  type TranslationEngine,
  type TranslationTargetLanguage,
} from '../../domain/tinyasr.types';
import { searchCues } from '../../domain/transcript-search';
import { resolveLookupLanguage } from '../../domain/word-lookup';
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
import { SubtitleSwitchButton } from './subtitle-switch-button';
import { StudioPanel } from './studio/studio-panel';
import { TranscriptViewport, type FilterTab } from './transcript-viewport';
import { usePlayerAccess } from './use-player-access';
import { usePractice } from './use-practice';
import { useReplay } from './use-replay';
import { usePrivateWindow, useSavedWords } from './use-saved-words';
import { useSidePanelTranscript, type SidePanelTranscriptState } from './use-sidepanel-transcript';
import { useSubtitleSwitch } from './use-subtitle-switch';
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

function countBookmarks(cues: readonly TranscriptCue[]): number {
  return cues.filter((cue) => cue.bookmarked).length;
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
  readonly session: SidePanelTranscriptState;
  readonly query: string;
  readonly tab: FilterTab;
  readonly hasCues: boolean;
  readonly bookmarkCount: number;
  readonly onQueryChange: (value: string) => void;
  readonly onTabChange: (tab: FilterTab) => void;
}

/** Tối đa hai hàng để dành chỗ cho lịch sử; chưa có câu nào thì ẩn phần tìm kiếm. */
function SidePanelFilters(props: SidePanelFiltersProps): ReactElement {
  const { session } = props;
  const copy = getMessages(session.locale).sidepanel;
  const control = useSubtitleSwitch(session);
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
      <div className="flex items-center gap-2">
        <SubtitleSwitchButton session={session} control={control} />
        {control.running && (
          <div className="min-w-0 flex-1">
            <DisplayModeControl locale={session.locale} value={session.displayMode} bilingual={session.translateTo !== 'off'} compact onChange={(mode) => void session.setDisplayMode(mode)} />
          </div>
        )}
      </div>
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
  const visibleCues = useMemo(() => filterCues(cues, tab, query), [cues, tab, query]);
  const practice = usePractice(session.record.tabId, resolveSpokenLang(session.detectedLang, session.record.lang), visibleCues);
  const practising = practice.target !== null;
  const replay = useReplay(session.record.tabId, session.reportReplayBlocked);

  return (
    <>
      {/* Đang luyện thì chỉ còn khung luyện. */}
      {!practising && (
        <SidePanelFilters
          session={session}
          query={query}
          tab={tab}
          hasCues={hasCues}
          bookmarkCount={countBookmarks(cues)}
          onQueryChange={setQuery}
          onTabChange={setSelectedTab}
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
        onPractice={(cue) => {
          replay.cancel();
          practice.start(cue);
        }}
        replay={replay}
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
    const lookupLang = resolveLookupLanguage(lang, session.translateTo, session.locale);
    if (!lookupLang) return undefined;
    return { lang: lookupLang, lookup, saving: { store: saved, title, isPrivate: isPrivate || inPrivateWindow } };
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
          canSaveWords={resolveLookupLanguage('en', session.translateTo, session.locale) !== null}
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
