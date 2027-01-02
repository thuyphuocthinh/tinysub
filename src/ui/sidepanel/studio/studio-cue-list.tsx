import { Download, SlidersHorizontal, Sparkles } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { getMessages } from '../../../domain/i18n';
import { getLanguagePack, type AppLocale } from '../../../domain/tinyasr.types';
import { Button } from '../../components/button';
import { EmptyState } from '../../components/empty-state';
import { StudioCueCard } from './studio-cue-card';
import { StudioOptionsCard } from './studio-options';
import type { FileStudio } from './use-file-studio';

/** Lúc đang nhận diện chỉ cần thấy nó chạy tới đâu; tệp vài giờ có tới hàng nghìn câu. */
const PREVIEW_LINES = 20;

export interface StudioCueListProps {
  readonly locale: AppLocale;
  readonly studio: FileStudio;
  readonly activeId: string | null;
}

function ReadyToolbar({ locale, studio }: Omit<StudioCueListProps, 'activeId'>): ReactElement {
  const copy = getMessages(locale).studio;
  const [showOptions, setShowOptions] = useState(false);
  const { cues, speedLabel, detectedLang, translationState } = studio.job;
  return (
    <>
      <div className="flex shrink-0 items-center justify-between gap-2 px-0.5">
        <span className="min-w-0 truncate text-[11.5px] font-medium text-ink-secondary tabular-nums">
          {speedLabel ? copy.completedSummary(cues.length, speedLabel) : copy.lineCount(cues.length)}
        </span>
        <Button variant={showOptions ? 'soft' : 'ghost'} size="sm" className="h-7 shrink-0 px-2" aria-expanded={showOptions} onClick={() => setShowOptions(!showOptions)}>
          <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{copy.optionsButton}</span>
        </Button>
      </div>
      {showOptions && <StudioOptionsCard locale={locale} studio={studio} />}
      {translationState === 'needs_download' && detectedLang && (
        <Button
          variant="soft"
          size="sm"
          fullWidth
          className="h-auto min-h-9 shrink-0 px-3.5 py-2 text-left leading-snug whitespace-normal"
          onClick={studio.translateExisting}
        >
          <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            {copy.downloadAndTranslateButton(getLanguagePack(detectedLang).label)}
          </span>
        </Button>
      )}
    </>
  );
}

export function StudioCueList({ locale, studio, activeId }: StudioCueListProps): ReactElement | null {
  const copy = getMessages(locale).studio;
  const { phase, cues } = studio.job;
  const isProcessing = phase === 'processing';
  if (phase === 'ready' && cues.length === 0) {
    return (
      <>
        <EmptyState icon={<Sparkles className="h-6 w-6" />} title={copy.noSpeechTitle} description={copy.noSpeechDesc} />
        <StudioOptionsCard locale={locale} studio={studio} />
      </>
    );
  }
  if (cues.length === 0) return null;
  const visible = isProcessing ? cues.slice(-PREVIEW_LINES) : cues;
  return (
    <>
      {phase === 'ready' && <ReadyToolbar locale={locale} studio={studio} />}
      {visible.map((cue) => (
        <StudioCueCard
          key={cue.id}
          cue={cue}
          locale={locale}
          isActive={cue.id === activeId}
          playable={studio.mediaUrl !== null}
          editable={!isProcessing}
          onPlay={studio.playFrom}
          onSave={studio.editCue}
        />
      ))}
    </>
  );
}
