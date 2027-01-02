import { Bookmark, Mic, Play } from 'lucide-react';
import type { ReactElement } from 'react';
import { getMessages } from '../../domain/i18n';
import { formatDisplayTimestamp } from '../../domain/subtitle-exporter';
import type { AppLocale, TranscriptCue } from '../../domain/tinyasr.types';
import { Button } from '../components/button';
import { cn } from '../lib/cn';

export interface CueCardProps {
  readonly cue: TranscriptCue;
  readonly locale: AppLocale;
  /** Bỏ trống khi xem phiên cũ: video đó có thể không còn mở. */
  readonly onSeek?: (cue: TranscriptCue) => void;
  readonly onPractice?: (cue: TranscriptCue) => void;
  readonly onToggleBookmark: (cueId: string) => void;
}

function CueActions({ cue, locale, onPractice, onToggleBookmark }: CueCardProps): ReactElement {
  const { sidepanel: copy, practice } = getMessages(locale);
  return (
    <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
      {onPractice && cue.seekable && (
        <Button variant="soft" size="none" className="h-7 gap-1 px-2 text-[11px]" onClick={() => onPractice(cue)}>
          <Mic className="h-3 w-3" aria-hidden="true" />
          {practice.start}
        </Button>
      )}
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
  );
}

/** Nút nằm trên hàng mốc giờ, để câu chữ dùng hết bề ngang. */
export function CueCard(props: CueCardProps): ReactElement {
  const { cue, locale, onSeek } = props;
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
        'group relative flex shrink-0 rounded-xl border transition-[background-color,border-color] duration-150 ease-out',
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
          'min-w-0 flex-1 flex-col items-start justify-start gap-1 rounded-xl p-2.5 text-left whitespace-normal disabled:opacity-100',
          canSeek ? 'cursor-pointer' : 'cursor-default',
        )}
      >
        <span className={cn('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums', stampTone)}>
          {canSeek && <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />}
          <span>{timestamp}</span>
        </span>
        <p className="m-0 text-[13px] leading-relaxed text-ink-primary break-words">{cue.text}</p>
        {cue.translatedText && (
          <p className="m-0 text-xs leading-relaxed font-medium text-accent-ink break-words">
            {cue.translatedText}
          </p>
        )}
      </Button>

      <CueActions {...props} />
    </article>
  );
}

/** Không dùng aria-live: chữ đổi liên tục sẽ làm trình đọc màn hình đọc dồn dập. */
export function LivePreviewBubble(props: {
  readonly liveLine: string;
  readonly translatedLine: string;
}): ReactElement {
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-dashed border-accent-border bg-accent-soft/50 px-3 py-2 text-xs leading-relaxed text-ink-primary">
      <span>{props.liveLine}</span>
      {props.translatedLine && (
        <span className="font-medium text-accent-ink">{props.translatedLine}</span>
      )}
    </div>
  );
}
