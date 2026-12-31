import { AlertCircle, AlertTriangle, Info, Loader2 } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { cn } from '../lib/cn';

export type InlineAlertTone = 'loading' | 'info' | 'warning' | 'error';

export interface InlineAlertProps {
  readonly tone: InlineAlertTone;
  readonly children: ReactNode;
  readonly action?: ReactNode;
  readonly className?: string;
}

interface ToneVisual {
  readonly role: 'status' | 'alert';
  readonly containerClass: string;
  readonly icon: ReactElement;
}

const TONE_VISUALS: Readonly<Record<InlineAlertTone, ToneVisual>> = {
  loading: {
    role: 'status',
    containerClass: 'bg-accent-soft border-accent-border text-accent-ink',
    icon: <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />,
  },
  info: {
    role: 'status',
    containerClass: 'bg-accent-soft border-accent-border text-accent-ink',
    icon: <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  },
  warning: {
    role: 'status',
    containerClass: 'bg-warning-soft border-warning-border text-warning-ink',
    icon: <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  },
  error: {
    role: 'alert',
    containerClass: 'bg-danger-soft border-danger-border text-danger-ink',
    icon: <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  },
};

export function InlineAlert({ tone, children, action, className }: InlineAlertProps): ReactElement {
  const visual = TONE_VISUALS[tone];

  return (
    <div
      role={visual.role}
      aria-live={visual.role === 'alert' ? 'assertive' : 'polite'}
      className={cn(
        'flex shrink-0 items-start gap-2 rounded-xl border px-3 py-2 text-xs leading-relaxed font-medium',
        visual.containerClass,
        className,
      )}
    >
      <span className="mt-0.5">{visual.icon}</span>
      <span className="min-w-0 flex-1 break-words">{children}</span>
      {action && <span className="shrink-0 self-center">{action}</span>}
    </div>
  );
}
