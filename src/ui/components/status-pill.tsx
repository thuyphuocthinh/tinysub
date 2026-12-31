import type { ReactElement } from 'react';
import type { SubtitleSessionStatus } from '../../domain/tinyasr.types';
import { cn } from '../lib/cn';

interface StatusVisual {
  readonly label: string;
  readonly pillClass: string;
  readonly dotClass: string;
}

const STATUS_VISUALS: Readonly<Record<SubtitleSessionStatus, StatusVisual>> = {
  idle: {
    label: 'Sẵn sàng',
    pillClass: 'bg-surface-subtle text-ink-muted border-border-subtle',
    dotClass: 'bg-ink-muted/60',
  },
  loading: {
    label: 'Đang tải…',
    pillClass: 'bg-accent-soft text-accent-ink border-accent-border',
    dotClass: 'bg-accent-ring animate-pulse',
  },
  listening: {
    label: 'Đang nghe',
    pillClass: 'bg-accent-soft text-accent-ink border-accent-border',
    dotClass: 'bg-accent-ring animate-pulse',
  },
  error: {
    label: 'Lỗi',
    pillClass: 'bg-danger-soft text-danger-ink border-danger-border',
    dotClass: 'bg-danger-solid',
  },
};

export interface StatusPillProps {
  readonly status: SubtitleSessionStatus;
  readonly className?: string;
}

export function StatusPill({ status, className }: StatusPillProps): ReactElement {
  const visual = STATUS_VISUALS[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold',
        visual.pillClass,
        className,
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', visual.dotClass)} aria-hidden="true" />
      <span>{visual.label}</span>
    </span>
  );
}
