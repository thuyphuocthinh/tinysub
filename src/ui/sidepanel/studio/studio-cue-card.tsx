import { Check, Pencil, Play, X } from 'lucide-react';
import { useState, type KeyboardEvent, type ReactElement } from 'react';
import { getMessages } from '../../../domain/i18n';
import { formatDisplayTimestamp } from '../../../domain/subtitle-exporter';
import type { AppLocale, TranscriptCue } from '../../../domain/tinyasr.types';
import { Button } from '../../components/button';
import { TextInput } from '../../components/text-input';
import { cn } from '../../lib/cn';

export interface StudioCueCardProps {
  readonly cue: TranscriptCue;
  readonly locale: AppLocale;
  readonly isActive: boolean;
  readonly editable: boolean;
  readonly onPlay: (seconds: number) => void;
  readonly onSave: (cueId: string, nextText: string, nextTranslated?: string) => void;
}

function CueEditForm(props: {
  readonly locale: AppLocale;
  readonly initialText: string;
  readonly initialTranslated?: string;
  readonly onConfirm: (text: string, translated?: string) => void;
  readonly onCancel: () => void;
}): ReactElement {
  const copy = getMessages(props.locale).studio;
  const [draftText, setDraftText] = useState(props.initialText);
  const [draftTrans, setDraftTrans] = useState(props.initialTranslated ?? '');
  const showTrans = props.initialTranslated !== undefined;

  const commit = (): void => {
    const clean = draftText.trim();
    if (clean) props.onConfirm(clean, showTrans ? draftTrans : undefined);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Enter') {
      event.preventDefault();
      commit();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      props.onCancel();
    }
  };

  return (
    <div className="flex flex-1 flex-col gap-1.5">
      <TextInput value={draftText} onChange={setDraftText} onKeyDown={handleKeyDown} placeholder={copy.originalPlaceholder} aria-label={copy.originalPlaceholder} autoFocus />
      {showTrans && (
        <TextInput value={draftTrans} onChange={setDraftTrans} onKeyDown={handleKeyDown} placeholder={copy.translatedPlaceholder} aria-label={copy.translatedPlaceholder} />
      )}
      <div className="flex items-center justify-end gap-1">
        <Button variant="ghost" size="icon" aria-label={copy.cancelEditLabel} onClick={props.onCancel}>
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
        <Button variant="soft" size="icon" disabled={!draftText.trim()} aria-label={copy.saveCueLabel} onClick={commit}>
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

function CueReadBody(props: {
  readonly cue: TranscriptCue;
  readonly locale: AppLocale;
  readonly editable: boolean;
  readonly onPlay: (seconds: number) => void;
  readonly onEdit: () => void;
}): ReactElement {
  const copy = getMessages(props.locale).studio;
  const startLabel = formatDisplayTimestamp(props.cue.startSec);
  const endLabel = formatDisplayTimestamp(props.cue.endSec);

  return (
    <>
      <Button
        variant="plain"
        size="none"
        onClick={() => props.onPlay(props.cue.startSec)}
        title={copy.playAtTooltip(startLabel)}
        className="min-w-0 flex-1 flex-col items-start justify-start gap-1 rounded-xl p-2.5 pr-1 text-left whitespace-normal"
      >
        <span className="inline-flex items-center gap-1 rounded-md border border-accent-border bg-accent-soft px-1.5 py-0.5 text-[11px] font-semibold text-accent-ink tabular-nums transition-colors duration-150 group-hover:bg-accent-border/40">
          <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
          <span>{`${startLabel} – ${endLabel}`}</span>
        </span>
        <p className="m-0 w-full min-w-0 text-[13px] leading-relaxed text-ink-primary [overflow-wrap:anywhere]">
          {props.cue.text}
        </p>
        {props.cue.translatedText && (
          <p className="m-0 w-full min-w-0 text-xs leading-relaxed font-medium text-accent-ink [overflow-wrap:anywhere]">
            {props.cue.translatedText}
          </p>
        )}
      </Button>
      {props.editable && (
        <div className="shrink-0 pt-2 pr-2">
          <Button variant="ghost" size="icon" aria-label={copy.editCueLabel} title={copy.editCueLabel} onClick={props.onEdit}>
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      )}
    </>
  );
}

export function StudioCueCard({ cue, locale, isActive, editable, onPlay, onSave }: StudioCueCardProps): ReactElement {
  const [editing, setEditing] = useState(false);
  const cardTone = isActive
    ? 'border-accent-ring bg-accent-soft/60 hover:bg-accent-soft/80'
    : 'border-border-subtle bg-surface-card hover:bg-surface-subtle/75 hover:border-accent-border';
  const cardClass = cn(
    'group flex min-w-0 shrink-0 items-start gap-1 rounded-xl border transition-[background-color,border-color] duration-150 ease-out',
    editing ? 'p-2.5' : 'p-0',
    cardTone,
  );

  if (editing) {
    return (
      <article className={cardClass}>
        <CueEditForm
          locale={locale}
          initialText={cue.text}
          initialTranslated={cue.translatedText}
          onCancel={() => setEditing(false)}
          onConfirm={(text, translated) => {
            onSave(cue.id, text, translated);
            setEditing(false);
          }}
        />
      </article>
    );
  }

  return (
    <article className={cardClass}>
      <CueReadBody cue={cue} locale={locale} editable={editable} onPlay={onPlay} onEdit={() => setEditing(true)} />
    </article>
  );
}
