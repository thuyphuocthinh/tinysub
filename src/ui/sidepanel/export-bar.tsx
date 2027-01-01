import { Download, NotebookText, Trash2 } from 'lucide-react';
import type { ReactElement } from 'react';
import { getMessages } from '../../domain/i18n';
import { exportToStudySheet } from '../../domain/study-sheet';
import { exportToMarkdown, exportToSrt, exportToVtt } from '../../domain/subtitle-exporter';
import type { AppLocale, TranscriptCue } from '../../domain/tinyasr.types';
import { Button } from '../components/button';
import { cn } from '../lib/cn';

export interface ExportBarProps {
  readonly cues: readonly TranscriptCue[];
  readonly title: string;
  readonly locale: AppLocale;
  readonly bookmarksOnly: boolean;
  readonly showShortcutHint?: boolean;
  readonly onDelete?: () => void;
}

function buildFilename(title: string, ext: 'srt' | 'vtt' | 'md' | 'html'): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9\u00c0-\u1ef9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const base = slug || 'tinysub-transcript';
  return `${base}.${ext}`;
}

function downloadTextFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

function ShortcutHint(props: { readonly locale: AppLocale; readonly count: number }): ReactElement {
  const copy = getMessages(props.locale).sidepanel;
  return (
    <div className="flex items-center justify-between gap-2 text-[11px] text-ink-muted">
      <span>
        {copy.shortcutPrefix}{' '}
        <kbd
          translate="no"
          className="rounded border border-border-strong bg-surface-subtle px-1 py-0.5 font-mono text-[10px] text-ink-primary"
        >
          Alt+B
        </kbd>{' '}
        {copy.shortcutSuffix}
      </span>
      <span className="tabular-nums font-medium">{copy.cueCount(props.count)}</span>
    </div>
  );
}

/** Nút chính: tệp ôn tập ai cũng mở được; các đuôi tệp bên dưới dành cho trình phát và ghi chú. */
function StudySheetButton(props: {
  readonly cues: readonly TranscriptCue[];
  readonly title: string;
  readonly locale: AppLocale;
}): ReactElement {
  const { cues, title, locale } = props;
  const { history, sidepanel } = getMessages(locale);
  const handleClick = (): void => {
    const sheet = exportToStudySheet(cues, {
      title: title || history.untitled,
      locale,
      labels: {
        time: history.columnTime,
        original: history.columnOriginal,
        translation: history.columnTranslation,
        pinned: history.pinnedLine,
        lineCount: sidepanel.cueCount(cues.length),
      },
    });
    downloadTextFile(sheet, buildFilename(title, 'html'), 'text/html');
  };
  return (
    <Button variant="soft" size="sm" fullWidth disabled={cues.length === 0} onClick={handleClick} title={history.studySheetHint}>
      <NotebookText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{history.studySheet}</span>
    </Button>
  );
}

export function ExportBar({
  cues,
  title,
  locale,
  bookmarksOnly,
  showShortcutHint = true,
  onDelete,
}: ExportBarProps): ReactElement {
  const copy = getMessages(locale).sidepanel;
  const targetCues = bookmarksOnly ? cues.filter((cue) => cue.bookmarked) : cues;
  const disabled = targetCues.length === 0;

  const handleSrt = (): void => {
    downloadTextFile(exportToSrt(targetCues), buildFilename(title, 'srt'), 'application/x-subrip');
  };

  const handleVtt = (): void => {
    downloadTextFile(exportToVtt(targetCues), buildFilename(title, 'vtt'), 'text/vtt');
  };

  const handleMarkdown = (): void => {
    const md = exportToMarkdown(cues, { title: title || 'TinySub Notes', bookmarksOnly });
    downloadTextFile(md, buildFilename(title, 'md'), 'text/markdown');
  };

  return (
    <footer className="flex flex-col gap-2 border-t border-border-subtle bg-surface-card px-3.5 py-2.5">
      {showShortcutHint && <ShortcutHint locale={locale} count={targetCues.length} />}

      <StudySheetButton cues={targetCues} title={title} locale={locale} />
      <div className={cn('grid gap-1.5', onDelete ? 'grid-cols-[1fr_1fr_1fr_auto]' : 'grid-cols-3')}>
        <Button variant="secondary" size="sm" className="min-w-0 px-2" disabled={disabled} onClick={handleSrt}>
          <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span translate="no">.SRT</span>
        </Button>
        <Button variant="secondary" size="sm" className="min-w-0 px-2" disabled={disabled} onClick={handleVtt}>
          <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span translate="no">.VTT</span>
        </Button>
        <Button variant="secondary" size="sm" className="min-w-0 px-2" disabled={disabled} onClick={handleMarkdown}>
          <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span translate="no">.MD</span>
        </Button>
        {onDelete && (
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onDelete} aria-label={copy.clearTranscriptLabel} title={copy.clearTranscriptLabel}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}
      </div>
    </footer>
  );
}
