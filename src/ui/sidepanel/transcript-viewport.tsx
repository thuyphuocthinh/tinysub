import { ArrowDown, Bookmark, Captions, Download, Search, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactElement } from 'react';
import { getMessages, type AppMessages } from '../../domain/i18n';
import {
  getLanguagePack,
  isRunningStatus,
  type TinyAsrLanguageCode,
  type TranscriptCue,
  type TranslationState,
} from '../../domain/tinyasr.types';
import { Button } from '../components/button';
import { DownloadNotice } from '../components/download-notice';
import { EmptyState } from '../components/empty-state';
import { HiddenSubtitlesNotice } from '../components/hidden-subtitles-notice';
import { InlineAlert } from '../components/inline-alert';
import { WaitingSpeechNotice } from '../components/waiting-speech-notice';
import { cn } from '../lib/cn';
import { CueCard, LivePreviewBubble, WordHint, type WordTools } from './cue-card';
import { ReplayBar } from './replay-bar';
import type { ReplayState } from './use-replay';
import type { SidePanelTranscriptState } from './use-sidepanel-transcript';

export type FilterTab = 'all' | 'bookmarks';
type EmptyVariant = 'search' | 'bookmarks' | 'listening' | 'idle';

function renderEmptyIcon(variant: EmptyVariant): ReactElement {
  if (variant === 'search') return <Search className="h-6 w-6" />;
  if (variant === 'bookmarks') return <Bookmark className="h-6 w-6" />;
  return <Captions className="h-6 w-6" />;
}

function resolveEmptyCopy(
  copy: AppMessages['sidepanel'],
  query: string,
  tab: FilterTab,
  isRunning: boolean,
): { readonly variant: EmptyVariant; readonly title: string; readonly description: string } {
  if (query.trim()) return { variant: 'search', title: copy.emptySearchTitle, description: copy.emptySearchDesc };
  if (tab === 'bookmarks') return { variant: 'bookmarks', title: copy.emptyBookmarksTitle, description: copy.emptyBookmarksDesc };
  if (isRunning) return { variant: 'listening', title: copy.emptyListeningTitle, description: copy.emptyListeningDesc };
  return { variant: 'idle', title: copy.emptyIdleTitle, description: copy.emptyIdleDesc };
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
  readonly session: SidePanelTranscriptState;
  /** Các câu còn lại sau khi lọc. */
  readonly cues: readonly TranscriptCue[];
  readonly tab: FilterTab;
  readonly query: string;
  readonly historyCount: number;
  readonly onOpenHistory: () => void;
  readonly practising: boolean;
  readonly onPractice: (cue: TranscriptCue) => void;
  readonly tools: WordTools | undefined;
  readonly replay: ReplayState;
}

/** Nằm ngoài danh sách tự cuộn để không bị trôi khỏi tầm nhìn. */
function SessionNotices({ session }: { readonly session: SidePanelTranscriptState }): ReactElement {
  const { locale, status, download } = session;
  const messages = getMessages(locale);
  const isLoading = status === 'loading' && session.record.cues.length === 0;
  return (
    <div className="flex flex-col gap-2 px-3.5 pt-3 empty:hidden">
      {session.actionError && (
        <ErrorBanner message={session.actionError} dismissLabel={messages.sidepanel.dismissNoticeLabel} onClose={session.clearError} />
      )}
      <TranslationBanner copy={messages.popup} state={session.translationState} downloading={session.downloadingPack} detectedLang={session.detectedLang} onDownload={() => void session.downloadTranslationPack()} />
      {download && <DownloadNotice locale={locale} progress={download} />}
      {isLoading && !download && <InlineAlert tone="loading">{messages.popup.loadingCopy}</InlineAlert>}
      {session.displayMode === 'hidden' && isRunningStatus(status) && (
        <HiddenSubtitlesNotice locale={locale} onShow={() => void session.setDisplayMode('both')} />
      )}
      {status === 'detecting' && <WaitingSpeechNotice locale={locale} />}
    </div>
  );
}

function LatestButton(props: { readonly label: string; readonly onClick: () => void }): ReactElement {
  return (
    <Button variant="primary" size="sm" onClick={props.onClick} className="absolute right-4 bottom-3 shadow-md">
      <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{props.label}</span>
    </Button>
  );
}

export function TranscriptViewport(props: TranscriptViewportProps): ReactElement {
  const [autoScroll, setAutoScroll] = useState(true);
  const listRef = useRef<HTMLDivElement>(null);
  const { session, cues } = props;
  const { locale, status, liveLine, liveTranslatedLine } = session;
  const messages = getMessages(locale);
  const replaying = props.replay.resumeSec !== null;

  // Đang đọc nghĩa thì câu mới không được đẩy từ đang tra trôi đi.
  const openCueId = props.tools?.lookup.word?.cueId;
  const isReadingWord = openCueId !== undefined && cues.some((cue) => cue.id === openCueId);

  useEffect(() => {
    if (!autoScroll || isReadingWord || !listRef.current) return;
    listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [cues.length, liveLine, liveTranslatedLine, autoScroll, isReadingWord]);

  const handleScroll = (): void => {
    const el = listRef.current;
    if (!el) return;
    setAutoScroll(el.scrollHeight - el.scrollTop - el.clientHeight < 48);
  };

  const empty = resolveEmptyCopy(messages.sidepanel, props.query, props.tab, isRunningStatus(status));
  const isWaiting =
    session.record.cues.length === 0 && (status === 'loading' || status === 'detecting');
  const offerHistory = ['idle', 'listening'].includes(empty.variant) && props.historyCount > 0;
  const showLive = Boolean(liveLine && props.tab === 'all' && !props.query.trim());

  return (
    // Đang luyện thì chỉ làm vô hình chứ không gỡ ra, để thoát là về đúng chỗ đang cuộn.
    <div className={cn('relative flex min-h-0 flex-1 flex-col', props.practising && 'invisible overflow-hidden')}>
      {!props.practising && <SessionNotices session={session} />}
      <div ref={listRef} onScroll={handleScroll} className={cn('flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-3.5 pt-3', replaying ? 'pb-16' : 'pb-3')}>
        {cues.length === 0 && !isWaiting && !showLive && (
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
        {cues.length > 0 && <WordHint locale={locale} tools={props.tools} />}
        {cues.map((cue) => (
          <CueCard key={cue.id} cue={cue} locale={locale} onSeek={props.replay.play} onPractice={props.onPractice} onToggleBookmark={(id) => void session.toggleBookmark(id)} tools={props.tools} />
        ))}
        {showLive && <LivePreviewBubble liveLine={liveLine} translatedLine={liveTranslatedLine} />}
      </div>
      <ReplayBar locale={locale} replay={props.replay} />
      {!autoScroll && !replaying && !props.practising && cues.length > 0 && (
        <LatestButton label={messages.sidepanel.latestButton} onClick={() => setAutoScroll(true)} />
      )}
    </div>
  );
}
