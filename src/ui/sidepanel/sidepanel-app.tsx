import { ArrowDown, Bookmark, Captions, Download, Search, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import {
  getLanguagePack,
  type SubtitleSessionStatus,
  type TinyAsrLanguageCode,
  type TranscriptCue,
  type TranslationState,
  type TranslationTargetLanguage,
} from '../../domain/tinyasr.types';
import { Button } from '../components/button';
import { EmptyState } from '../components/empty-state';
import { InlineAlert } from '../components/inline-alert';
import { SearchInput } from '../components/search-input';
import { SegmentedGroup, type SegmentedOption } from '../components/segmented-group';
import { StatusPill } from '../components/status-pill';
import { CueCard } from './cue-card';
import { ExportBar } from './export-bar';
import { useSidePanelTranscript } from './use-sidepanel-transcript';

type FilterTab = 'all' | 'bookmarks';
type EmptyVariant = 'search' | 'bookmarks' | 'idle';

const EMPTY_COPY: Readonly<Record<EmptyVariant, { title: string; description: string }>> = {
  search: {
    title: 'Không tìm thấy câu phù hợp',
    description: 'Thử đổi từ khóa tìm kiếm khác.',
  },
  bookmarks: {
    title: 'Chưa có câu nào được ghim',
    description: 'Bấm biểu tượng ghim hoặc nhấn Alt+B khi xem video.',
  },
  idle: {
    title: 'Chưa có lịch sử phụ đề',
    description: 'Mở biểu tượng TinySub trên thanh công cụ và bấm Bật phụ đề trực tiếp.',
  },
};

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

function resolveEmptyVariant(query: string, tab: FilterTab): EmptyVariant {
  if (query.trim()) return 'search';
  if (tab === 'bookmarks') return 'bookmarks';
  return 'idle';
}

function formatLanguageChip(
  detectedLang: TinyAsrLanguageCode | null,
  translateTo: TranslationTargetLanguage,
): string | null {
  if (!detectedLang) return null;
  const sourceBadge = getLanguagePack(detectedLang).badge;
  if (translateTo === 'off' || translateTo === detectedLang) return sourceBadge;
  return `${sourceBadge} → ${getLanguagePack(translateTo).badge}`;
}

function SidePanelHeader(props: {
  readonly status: SubtitleSessionStatus;
  readonly languageChip: string | null;
  readonly hasCues: boolean;
  readonly onClear: () => void;
}): ReactElement {
  return (
    <header className="flex items-center justify-between gap-2 border-b border-border-subtle bg-surface-card px-3.5 py-2.5">
      <div className="flex items-center gap-2">
        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-accent-border bg-accent-soft text-accent-ink">
          <Captions className="h-4 w-4" aria-hidden="true" />
        </span>
        <h1 translate="no" className="m-0 text-sm font-bold tracking-tight text-ink-primary">
          TinySub
        </h1>
        {props.languageChip && (
          <span
            translate="no"
            className="rounded-md border border-border-subtle bg-surface-subtle px-1.5 py-0.5 text-[10px] font-bold text-ink-secondary"
          >
            {props.languageChip}
          </span>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <StatusPill status={props.status} />
        <Button
          variant="ghost"
          size="icon"
          disabled={!props.hasCues}
          onClick={props.onClear}
          aria-label="Xóa lịch sử phụ đề"
          title="Xóa lịch sử phụ đề"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
    </header>
  );
}

function SidePanelFilters(props: {
  readonly query: string;
  readonly tab: FilterTab;
  readonly totalCount: number;
  readonly bookmarkCount: number;
  readonly onQueryChange: (value: string) => void;
  readonly onTabChange: (tab: FilterTab) => void;
}): ReactElement {
  const options: readonly SegmentedOption<FilterTab>[] = [
    { value: 'all', label: `Tất cả (${props.totalCount})` },
    { value: 'bookmarks', label: `Đã ghim (${props.bookmarkCount})` },
  ];

  return (
    <div className="flex flex-col gap-2.5 border-b border-border-subtle bg-surface-page px-3.5 py-2.5">
      <SearchInput
        name="transcript-search"
        value={props.query}
        onChange={props.onQueryChange}
        placeholder="Tìm trong lịch sử phụ đề…"
      />
      <SegmentedGroup
        label="Lọc phụ đề"
        options={options}
        value={props.tab}
        onChange={props.onTabChange}
      />
    </div>
  );
}

function TranslationBanner(props: {
  readonly state: TranslationState;
  readonly downloading: boolean;
  readonly detectedLang: TinyAsrLanguageCode | null;
  readonly onDownload: () => void;
}): ReactElement | null {
  if (props.downloading) {
    return <InlineAlert tone="loading">Đang tải…</InlineAlert>;
  }
  if (props.state === 'needs_download' && props.detectedLang) {
    return (
      <Button variant="soft" size="sm" fullWidth onClick={props.onDownload}>
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Tải gói dịch cho {getLanguagePack(props.detectedLang).label}</span>
      </Button>
    );
  }
  if (props.state === 'unavailable') {
    return (
      <InlineAlert tone="warning">
        Trình duyệt hiện chưa hỗ trợ dịch ngoại tuyến cho cặp ngôn ngữ này.
      </InlineAlert>
    );
  }
  return null;
}

function ErrorBanner(props: { readonly message: string; readonly onClose: () => void }): ReactElement {
  return (
    <div className="flex items-center gap-1.5">
      <InlineAlert tone="error" className="flex-1">
        {props.message}
      </InlineAlert>
      <Button variant="ghost" size="icon" aria-label="Đóng thông báo" onClick={props.onClose}>
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </Button>
    </div>
  );
}

function LivePreviewBubble(props: {
  readonly liveLine: string;
  readonly translatedLine: string;
}): ReactElement {
  return (
    <div
      aria-live="polite"
      className="flex flex-col gap-1 rounded-xl border border-dashed border-accent-border bg-accent-soft/50 px-3 py-2 text-xs leading-relaxed text-ink-primary"
    >
      <span>{props.liveLine}</span>
      {props.translatedLine && (
        <span className="font-medium text-accent-ink">{props.translatedLine}</span>
      )}
    </div>
  );
}

interface TranscriptViewportProps {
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
  readonly actionError: string | null;
  readonly onClearError: () => void;
  readonly onDownloadPack: () => void;
  readonly onSeek: (cue: TranscriptCue) => void;
  readonly onToggleBookmark: (cueId: string) => void;
}

function TranscriptViewport(props: TranscriptViewportProps): ReactElement {
  const [autoScroll, setAutoScroll] = useState(true);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!autoScroll || !listRef.current) return;
    listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [props.cues.length, props.liveLine, props.liveTranslatedLine, autoScroll]);

  const handleScroll = (): void => {
    const el = listRef.current;
    if (!el) return;
    setAutoScroll(el.scrollHeight - el.scrollTop - el.clientHeight < 48);
  };

  const emptyVariant = resolveEmptyVariant(props.query, props.tab);
  const emptyCopy = EMPTY_COPY[emptyVariant];
  const showLive = Boolean(props.liveLine && props.tab === 'all' && !props.query.trim());

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={listRef}
        onScroll={handleScroll}
        className="flex h-full flex-col gap-2 overflow-y-auto overscroll-contain px-3.5 py-3"
      >
        {props.actionError && <ErrorBanner message={props.actionError} onClose={props.onClearError} />}
        <TranslationBanner
          state={props.translationState}
          downloading={props.downloadingPack}
          detectedLang={props.detectedLang}
          onDownload={props.onDownloadPack}
        />
        {props.status === 'loading' && props.totalCount === 0 && (
          <InlineAlert tone="loading">Đang tải…</InlineAlert>
        )}
        {props.cues.length === 0 && props.status !== 'loading' && (
          <EmptyState icon={renderEmptyIcon(emptyVariant)} title={emptyCopy.title} description={emptyCopy.description} />
        )}
        {props.cues.map((cue) => (
          <CueCard key={cue.id} cue={cue} onSeek={props.onSeek} onToggleBookmark={props.onToggleBookmark} />
        ))}
        {showLive && <LivePreviewBubble liveLine={props.liveLine} translatedLine={props.liveTranslatedLine} />}
      </div>
      {!autoScroll && props.cues.length > 0 && (
        <Button variant="primary" size="sm" onClick={() => setAutoScroll(true)} className="absolute right-4 bottom-3 shadow-md">
          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Mới nhất</span>
        </Button>
      )}
    </div>
  );
}

export function SidePanelApp(): ReactElement {
  const session = useSidePanelTranscript();
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<FilterTab>('all');
  const cues = session.record.cues;

  const bookmarkCount = useMemo(() => cues.filter((cue) => cue.bookmarked).length, [cues]);
  const visibleCues = useMemo(() => filterCues(cues, tab, query), [cues, tab, query]);

  return (
    <div className="flex h-screen flex-col bg-surface-page text-ink-primary">
      <SidePanelHeader
        status={session.status}
        languageChip={formatLanguageChip(session.detectedLang, session.translateTo)}
        hasCues={cues.length > 0}
        onClear={() => void session.clearTranscript()}
      />
      <SidePanelFilters
        query={query}
        tab={tab}
        totalCount={cues.length}
        bookmarkCount={bookmarkCount}
        onQueryChange={setQuery}
        onTabChange={setTab}
      />
      <TranscriptViewport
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
        actionError={session.actionError}
        onClearError={session.clearError}
        onDownloadPack={() => void session.downloadTranslationPack()}
        onSeek={(item) => void session.seekToCue(item)}
        onToggleBookmark={(id) => void session.toggleBookmark(id)}
      />
      <ExportBar cues={cues} title={session.record.title} bookmarksOnly={tab === 'bookmarks'} />
    </div>
  );
}
