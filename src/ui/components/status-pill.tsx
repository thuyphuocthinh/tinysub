import type { ReactElement } from 'react';
import { getMessages } from '../../domain/i18n';
import type { AppLocale, SubtitleSessionStatus } from '../../domain/tinyasr.types';
import { cn } from '../lib/cn';

interface StatusVisual {
  readonly pillClass: string;
  readonly dotClass: string;
}

const STATUS_VISUALS: Readonly<Record<SubtitleSessionStatus, StatusVisual>> = {
  idle: {
    pillClass: 'bg-surface-subtle text-ink-muted border-border-subtle',
    dotClass: 'bg-ink-muted/60',
  },
  loading: {
    pillClass: 'bg-accent-soft text-accent-ink border-accent-border',
    dotClass: 'bg-accent-ring animate-pulse',
  },
  detecting: {
    pillClass: 'bg-accent-soft text-accent-ink border-accent-border',
    dotClass: 'bg-accent-ring',
  },
  listening: {
    pillClass: 'bg-accent-soft text-accent-ink border-accent-border',
    dotClass: 'bg-accent-ring animate-pulse',
  },
  error: {
    pillClass: 'bg-danger-soft text-danger-ink border-danger-border',
    dotClass: 'bg-danger-solid',
  },
};

export interface StatusPillProps {
  readonly status: SubtitleSessionStatus;
  readonly locale?: AppLocale;
  readonly className?: string;
}

export function StatusPill({ status, locale = 'vi', className }: StatusPillProps): ReactElement {
  const visual = STATUS_VISUALS[status];
  const label = getMessages(locale).status[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold',
        visual.pillClass,
        className,
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', visual.dotClass)} aria-hidden="true" />
      <span className="whitespace-nowrap">{label}</span>
    </span>
  );
}
