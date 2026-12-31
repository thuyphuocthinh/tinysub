import { ChevronDown, SlidersHorizontal } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import type { AppMessages } from '../../domain/i18n';
import type { SubtitleBackdropStyle, TinySubSettings } from '../../domain/tinyasr.types';
import { Button } from '../components/button';
import { SegmentedGroup, type SegmentedOption } from '../components/segmented-group';
import { cn } from '../lib/cn';

function resolveBackdropLabel(backdrop: SubtitleBackdropStyle, copy: AppMessages['popup']): string {
  if (backdrop === 'solid') return copy.backdropSolid;
  if (backdrop === 'outline') return copy.backdropOutline;
  return copy.backdropGlass;
}

export interface PopupAppearanceAccordionProps {
  readonly settings: TinySubSettings;
  readonly copy: AppMessages['popup'];
  readonly fontSizeOptions: readonly SegmentedOption<number>[];
  readonly backdropOptions: readonly SegmentedOption<SubtitleBackdropStyle>[];
  readonly onUpdate: (patch: Partial<TinySubSettings>) => void;
}

export function PopupAppearanceAccordion({
  settings,
  copy,
  fontSizeOptions,
  backdropOptions,
  onUpdate,
}: PopupAppearanceAccordionProps): ReactElement {
  const [open, setOpen] = useState(false);
  const summary = `${settings.fontSizePx}px · ${resolveBackdropLabel(settings.backdrop, copy)}`;

  return (
    <div className="border-t border-border-subtle pt-2.5">
      <Button
        variant="plain"
        size="none"
        fullWidth
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="justify-between rounded-lg px-2 py-1.5 text-xs text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary"
      >
        <span className="inline-flex items-center gap-1.5 font-medium">
          <SlidersHorizontal className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
          <span>{copy.appearanceLabel}</span>
        </span>
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-muted tabular-nums">
          <span>{summary}</span>
          <ChevronDown
            className={cn(
              'h-3.5 w-3.5 transition-transform duration-150 ease-out',
              open ? 'rotate-180' : '',
            )}
            aria-hidden="true"
          />
        </span>
      </Button>

      {open && (
        <div className="mt-2.5 flex flex-col gap-2.5">
          <SegmentedGroup
            label={copy.fontSizeLabel}
            valueLabel={`${settings.fontSizePx}px`}
            options={fontSizeOptions}
            value={settings.fontSizePx}
            onChange={(fontSizePx) => onUpdate({ fontSizePx })}
          />
          <SegmentedGroup
            label={copy.backdropLabel}
            options={backdropOptions}
            value={settings.backdrop}
            onChange={(backdrop) => onUpdate({ backdrop })}
          />
        </div>
      )}
    </div>
  );
}
