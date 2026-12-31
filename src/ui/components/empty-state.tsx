import type { ReactElement, ReactNode } from 'react';
import { cn } from '../lib/cn';

export interface EmptyStateProps {
  readonly icon: ReactNode;
  readonly title: string;
  readonly description: string;
  readonly action?: ReactNode;
  readonly className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps): ReactElement {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-1.5 px-4 py-12 text-center text-xs text-ink-muted',
        className,
      )}
    >
      <span className="opacity-60" aria-hidden="true">
        {icon}
      </span>
      <p className="m-0 font-semibold text-ink-secondary">{title}</p>
      <p className="m-0 max-w-[240px] leading-relaxed">{description}</p>
      {action}
    </div>
  );
}
