import { Bookmark, Play } from 'lucide-react';
import type { ReactElement } from 'react';
import { getMessages } from '../../domain/i18n';
import { formatDisplayTimestamp } from '../../domain/subtitle-exporter';
import type {
  AppLocale,
  SubtitleDisplayMode,
  TranscriptCue,
} from '../../domain/tinyasr.types';
import { Button } from '../components/button';
import { cn } from '../lib/cn';

export interface CueCardProps {
  readonly cue: TranscriptCue;
  readonly locale: AppLocale;
  readonly displayMode: SubtitleDisplayMode;
  /** Bỏ trống khi xem phiên cũ: video đó có thể không còn mở. */
  readonly onSeek?: (cue: TranscriptCue) => void;
  readonly onToggleBookmark: (cueId: string) => void;
}

function CueBody(props: {
  readonly text: string;
  readonly translatedText?: string;
  readonly displayMode: SubtitleDisplayMode;
}): ReactElement {
  const { text, translatedText, displayMode } = props;
  if (displayMode === 'original') {
    return <p className="m-0 text-[13px] leading-relaxed text-ink-primary break-words">{text}</p>;
  }
  if (displayMode === 'translated') {
    if (translatedText) {
      return (
        <p className="m-0 text-[13px] leading-relaxed text-ink-primary break-words">
          {translatedText}
        </p>
      );
    }
    return <p className="m-0 text-xs leading-relaxed text-ink-muted break-words">{text}</p>;
  }
  return (
    <>
      <p className="m-0 text-[13px] leading-relaxed text-ink-primary break-words">{text}</p>
      {translatedText && (
        <p className="m-0 text-xs leading-relaxed font-medium text-accent-ink break-words">
          {translatedText}
        </p>
      )}
    </>
  );
}

export function CueCard({ cue, locale, displayMode, onSeek, onToggleBookmark }: CueCardProps): ReactElement {
  const copy = getMessages(locale).sidepanel;
  const timestamp = formatDisplayTimestamp(cue.startSec);
  const canSeek = cue.seekable && onSeek !== undefined;
  const seekTitle = canSeek ? copy.seekTooltip(timestamp) : copy.nonSeekableTooltip;
  const cardTone = cue.bookmarked
    ? 'border-accent-border bg-accent-soft/45 hover:bg-accent-soft/75'
    : 'border-border-subtle bg-surface-card hover:bg-surface-subtle/75 hover:border-accent-border';
  const stampTone = canSeek
    ? 'bg-accent-soft text-accent-ink border border-accent-border transition-colors duration-150 group-hover:bg-accent-border/40'
    : 'bg-surface-subtle text-ink-muted border border-border-subtle';

  return (
    <article
      className={cn(
        'group flex shrink-0 items-start gap-1 rounded-xl border transition-[background-color,border-color] duration-150 ease-out',
        cardTone,
      )}
    >
      <Button
        variant="plain"
        size="none"
        disabled={!canSeek}
        onClick={() => onSeek?.(cue)}
        title={onSeek ? seekTitle : undefined}
        className={cn(
          'min-w-0 flex-1 flex-col items-start justify-start gap-1 rounded-xl p-2.5 pr-1 text-left whitespace-normal disabled:opacity-100',
          canSeek ? 'cursor-pointer' : 'cursor-default',
        )}
      >
        <span className={cn('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums', stampTone)}>
          {canSeek && <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />}
          <span>{timestamp}</span>
        </span>
        <CueBody text={cue.text} translatedText={cue.translatedText} displayMode={displayMode} />
      </Button>

      <div className="shrink-0 pt-2 pr-2">
        <Button
          variant={cue.bookmarked ? 'soft' : 'ghost'}
          size="icon"
          aria-label={cue.bookmarked ? copy.removeBookmarkLabel : copy.addBookmarkLabel}
          aria-pressed={cue.bookmarked}
          onClick={() => onToggleBookmark(cue.id)}
        >
          <Bookmark className={cn('h-3.5 w-3.5', cue.bookmarked ? 'fill-current' : '')} aria-hidden="true" />
        </Button>
      </div>
    </article>
  );
}

export function LivePreviewBubble(props: {
  readonly liveLine: string;
  readonly translatedLine: string;
  readonly displayMode: SubtitleDisplayMode;
}): ReactElement | null {
  const { liveLine, translatedLine, displayMode } = props;
  if (displayMode === 'translated') {
    if (!translatedLine) return null;
    return (
      <div
        aria-live="polite"
        className="flex flex-col gap-1 rounded-xl border border-dashed border-accent-border bg-accent-soft/50 px-3 py-2 text-xs leading-relaxed text-ink-primary"
      >
        <span>{translatedLine}</span>
      </div>
    );
  }
  const showTrans = displayMode !== 'original' && Boolean(translatedLine);
  return (
    <div
      aria-live="polite"
      className="flex flex-col gap-1 rounded-xl border border-dashed border-accent-border bg-accent-soft/50 px-3 py-2 text-xs leading-relaxed text-ink-primary"
    >
      <span>{liveLine}</span>
      {showTrans && <span className="font-medium text-accent-ink">{translatedLine}</span>}
    </div>
  );
}
