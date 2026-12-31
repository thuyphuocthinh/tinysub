import { Download } from 'lucide-react';
import type { ReactElement } from 'react';
import { getMessages } from '../../domain/i18n';
import type { AppLocale, DownloadProgress } from '../../domain/tinyasr.types';
import { cn } from '../lib/cn';

/** Lần tải đầu tiên: nói lý do phải chờ và cho thấy app vẫn đang chạy, không nêu dung lượng. */
export function DownloadNotice(props: {
  readonly locale: AppLocale;
  readonly progress: DownloadProgress;
}): ReactElement {
  const copy = getMessages(props.locale).session;
  const { ratio } = props.progress;
  const isKnown = ratio !== null;
  return (
    <div className="flex shrink-0 flex-col gap-2 rounded-xl border border-accent-border bg-accent-soft px-3 py-2 text-xs leading-relaxed font-medium text-accent-ink">
      <div role="status" className="flex items-start gap-2">
        <Download className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1">{copy.firstDownload}</span>
      </div>
      <div
        role="progressbar"
        aria-label={copy.downloadLabel}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={isKnown ? Math.round(ratio * 100) : undefined}
        className="h-1.5 overflow-hidden rounded-full bg-accent-border"
      >
        <div
          className={cn(
            'h-full rounded-full bg-accent-ring',
            isKnown ? 'transition-[width] duration-300 ease-out' : 'w-1/3 animate-indeterminate',
          )}
          style={isKnown ? { width: `${ratio * 100}%` } : undefined}
        />
      </div>
    </div>
  );
}
