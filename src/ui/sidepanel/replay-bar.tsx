import { Play } from 'lucide-react';
import type { ReactElement } from 'react';
import { getMessages } from '../../domain/i18n';
import { formatDisplayTimestamp } from '../../domain/subtitle-exporter';
import type { AppLocale } from '../../domain/tinyasr.types';
import { Button } from '../components/button';
import type { ReplayState } from './use-replay';

/** Nổi ở đáy danh sách nên không đẩy câu nào đi chỗ khác. */
export function ReplayBar({ locale, replay }: { readonly locale: AppLocale; readonly replay: ReplayState }): ReactElement | null {
  const { cue, resumeSec } = replay;
  if (!cue || resumeSec === null) return null;
  const copy = getMessages(locale).practice;
  return (
    <div
      role="group"
      aria-label={copy.replaying(formatDisplayTimestamp(cue.startSec))}
      className="absolute inset-x-3.5 bottom-3 rounded-xl border border-border-strong bg-surface-elevated p-1.5 shadow-lg"
    >
      <Button variant="primary" size="sm" fullWidth className="tabular-nums" onClick={replay.resume}>
        <Play className="h-3 w-3 shrink-0 fill-current" aria-hidden="true" />
        <span>{copy.continueFrom(formatDisplayTimestamp(resumeSec))}</span>
      </Button>
    </div>
  );
}
