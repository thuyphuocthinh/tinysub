import { Eye, EyeOff } from 'lucide-react';
import type { ReactElement } from 'react';
import { getMessages } from '../../domain/i18n';
import type { AppLocale, SubtitleDisplayMode } from '../../domain/tinyasr.types';
import { cn } from '../lib/cn';

export interface DisplayModeControlProps {
  readonly locale: AppLocale;
  readonly value: SubtitleDisplayMode;
  readonly bilingual: boolean;
  readonly compact?: boolean;
  readonly onChange: (mode: SubtitleDisplayMode) => void;
}

function combineVisibility(showOriginal: boolean, showTranslated: boolean): SubtitleDisplayMode {
  if (showOriginal && showTranslated) return 'both';
  if (showOriginal) return 'original';
  if (showTranslated) return 'translated';
  return 'hidden';
}

interface VisibilityChipProps {
  readonly label: string;
  readonly active: boolean;
  readonly compact: boolean;
  readonly onToggle: () => void;
}

function VisibilityChip({ label, active, compact, onToggle }: VisibilityChipProps): ReactElement {
  const tone = active
    ? 'border-accent-border bg-accent-soft text-accent-ink hover:bg-accent-border/45 hover:border-accent-ring font-semibold'
    : 'border-border-subtle bg-surface-subtle text-ink-muted hover:bg-surface-hover/75 hover:text-ink-primary hover:border-border-strong font-medium';
  const size = compact ? 'h-6 px-2 text-[11px] gap-1 rounded-lg' : 'h-8 px-2.5 text-xs gap-1.5 rounded-xl flex-1';

  const iconClass = compact ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0';
  const Icon = active ? Eye : EyeOff;

  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onToggle}
      className={cn(
        'inline-flex items-center justify-center border whitespace-nowrap select-none cursor-pointer',
        'transition-[background-color,color,border-color] duration-150 ease-out',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring',
        tone,
        size,
      )}
    >
      <Icon className={iconClass} aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}

export function DisplayModeControl({
  locale,
  value,
  bilingual,
  compact = false,
  onChange,
}: DisplayModeControlProps): ReactElement {
  const copy = getMessages(locale).popup;
  const showOriginal = value === 'both' || value === 'original';
  const showTranslated = bilingual && (value === 'both' || value === 'translated');

  const toggleOriginal = (): void => {
    if (!bilingual) {
      onChange(value === 'hidden' ? 'both' : 'hidden');
      return;
    }
    onChange(combineVisibility(!showOriginal, showTranslated));
  };

  const toggleTranslated = (): void => {
    onChange(combineVisibility(showOriginal, !showTranslated));
  };

  const origLabel = compact ? copy.displayToggleOriginalShort : copy.displayToggleOriginal;
  const transLabel = compact ? copy.displayToggleTranslatedShort : copy.displayToggleTranslated;

  if (compact) {
    return (
      <div role="group" aria-label={copy.displayModeLabel} className="flex items-center justify-end gap-2">
        {/* Hẹp thì nhường chỗ cho nút; biểu tượng con mắt đã nói lên ý này. */}
        <span className="max-[379px]:hidden text-[11.5px] font-medium text-ink-secondary">{copy.displayModeLabel}</span>
        <div className="flex items-center gap-1.5">
          <VisibilityChip label={origLabel} active={showOriginal} compact onToggle={toggleOriginal} />
          {bilingual && (
            <VisibilityChip label={transLabel} active={showTranslated} compact onToggle={toggleTranslated} />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-ink-secondary">{copy.displayModeLabel}</span>
      <div className="flex items-center gap-2">
        <VisibilityChip label={origLabel} active={showOriginal} compact={false} onToggle={toggleOriginal} />
        {bilingual && (
          <VisibilityChip label={transLabel} active={showTranslated} compact={false} onToggle={toggleTranslated} />
        )}
      </div>
    </div>
  );
}
