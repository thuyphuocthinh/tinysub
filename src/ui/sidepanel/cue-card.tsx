import { Bookmark, Play } from 'lucide-react';
import type { ReactElement } from 'react';
import { getMessages } from '../../domain/i18n';
import { formatDisplayTimestamp } from '../../domain/subtitle-exporter';
import type { AppLocale, TranscriptCue } from '../../domain/tinyasr.types';
import { Button } from '../components/button';
import { cn } from '../lib/cn';

export interface CueCardProps {
  readonly cue: TranscriptCue;
  readonly locale: AppLocale;
  readonly onSeek: (cue: TranscriptCue) => void;
  readonly onToggleBookmark: (cueId: string) => void;
}

export function CueCard({ cue, locale, onSeek, onToggleBookmark }: CueCardProps): ReactElement {
  const copy = getMessages(locale).sidepanel;
  const timestamp = formatDisplayTimestamp(cue.startSec);
  const cardTone = cue.bookmarked
    ? 'border-accent-border bg-accent-soft/45'
    : 'border-border-subtle bg-surface-card hover:border-border-strong';
  const stampTone = cue.seekable
    ? 'bg-accent-soft text-accent-ink border border-accent-border'
    : 'bg-surface-subtle text-ink-muted border border-border-subtle';

  return (
    <article
      className={cn(
        'flex items-start gap-2 rounded-xl border p-2.5',
        'transition-[background-color,border-color] duration-150 ease-out',
        cardTone,
      )}
    >
      <Button
        variant="plain"
        size="none"
        disabled={!cue.seekable}
        onClick={() => onSeek(cue)}
        title={cue.seekable ? copy.seekTooltip(timestamp) : copy.nonSeekableTooltip}
        className={cn(
          'min-w-0 flex-1 flex-col items-start justify-start gap-1 text-left disabled:opacity-100',
          cue.seekable ? 'cursor-pointer' : 'cursor-default',
        )}
      >
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums',
            stampTone,
          )}
        >
          {cue.seekable && <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />}
          <span>{timestamp}</span>
        </span>
        <p className="m-0 text-[13px] leading-relaxed text-ink-primary break-words">{cue.text}</p>
        {cue.translatedText && (
          <p className="m-0 text-xs leading-relaxed font-medium text-accent-ink break-words">
            {cue.translatedText}
          </p>
        )}
      </Button>

      <Button
        variant={cue.bookmarked ? 'soft' : 'ghost'}
        size="icon"
        aria-label={cue.bookmarked ? copy.removeBookmarkLabel : copy.addBookmarkLabel}
        aria-pressed={cue.bookmarked}
        onClick={() => onToggleBookmark(cue.id)}
      >
        <Bookmark className={cn('h-3.5 w-3.5', cue.bookmarked ? 'fill-current' : '')} aria-hidden="true" />
      </Button>
    </article>
  );
}
