import { ChevronLeft, ChevronRight, Ear, Languages, MessageCircle, X } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { getMessages, type AppMessages } from '../../domain/i18n';
import { PRACTICE_RATES, type PracticePhase, type PracticeRate } from '../../domain/practice';
import type { AppLocale } from '../../domain/tinyasr.types';
import { Button } from '../components/button';
import { InlineAlert } from '../components/inline-alert';
import { SegmentedGroup, type SegmentedOption } from '../components/segmented-group';
import { cn } from '../lib/cn';
import { WHOLE_LINE, type PracticeState } from './use-practice';

function toRateOptions(locale: AppLocale): readonly SegmentedOption<PracticeRate>[] {
  return PRACTICE_RATES.map((rate) => ({ value: rate, label: `${rate.toLocaleString(locale)}x` }));
}

function PhasePill(props: {
  readonly copy: AppMessages['practice'];
  readonly phase: PracticePhase;
}): ReactElement {
  const speaking = props.phase === 'speak';
  const Icon = speaking ? MessageCircle : Ear;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold',
        speaking
          ? 'border-transparent bg-accent-solid text-accent-on-solid'
          : 'border-border-subtle bg-surface-subtle text-ink-secondary',
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {speaking ? props.copy.speak : props.copy.listen}
    </span>
  );
}

/** Câu dài: hiện trọn câu cho đủ ngữ cảnh, đoạn đang luyện đậm hơn phần còn lại. */
function PracticeText({ practice }: { readonly practice: PracticeState }): ReactElement | null {
  const { target } = practice;
  if (!target) return null;
  const whole = target.part === WHOLE_LINE;
  return (
    <p className="m-0 max-h-40 overflow-y-auto text-lg leading-relaxed font-semibold break-words text-ink-primary">
      {whole && target.cue.text}
      {!whole &&
        target.spans.map((span, index) => (
          <span key={span.startSec} className={index === target.part ? '' : 'font-normal text-ink-muted'}>
            {`${span.text} `}
          </span>
        ))}
    </p>
  );
}

function PracticeControls(props: {
  readonly locale: AppLocale;
  readonly copy: AppMessages['practice'];
  readonly practice: PracticeState;
}): ReactElement | null {
  const { copy, practice } = props;
  const { target, neighbours } = practice;
  if (!target) return null;
  const { previous, next } = neighbours;
  const partOptions = [
    ...target.spans.map((_, index) => ({ value: index, label: String(index + 1) })),
    { value: WHOLE_LINE, label: copy.wholeLine },
  ];
  return (
    <>
      <div className="flex gap-3">
        <SegmentedGroup className="w-28 shrink-0" label={copy.speed} options={toRateOptions(props.locale)} value={practice.rate} onChange={practice.setRate} />
        {target.spans.length > 1 && (
          <SegmentedGroup className="min-w-0 flex-1" label={copy.part} options={partOptions} value={target.part} onChange={practice.selectPart} />
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" size="sm" disabled={!previous} onClick={() => previous && practice.start(previous)}>
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          {copy.previous}
        </Button>
        <Button variant="secondary" size="sm" disabled={!next} onClick={() => next && practice.start(next)}>
          {copy.next}
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </div>
    </>
  );
}

export function PracticeCard(props: {
  readonly locale: AppLocale;
  readonly practice: PracticeState;
}): ReactElement | null {
  const { practice } = props;
  const copy = getMessages(props.locale).practice;
  const [showTranslation, setShowTranslation] = useState(true);

  if (practice.unavailable) {
    return (
      <div className="px-3.5 pt-3">
        <InlineAlert tone="warning" action={<Button variant="ghost" size="sm" onClick={practice.dismiss}>{copy.dismiss}</Button>}>
          {copy.unavailable}
        </InlineAlert>
      </div>
    );
  }
  if (!practice.target) return null;
  const { translatedText } = practice.target.cue;
  const translationLabel = showTranslation ? copy.hideTranslation : copy.showTranslation;
  return (
    <section
      aria-label={copy.title}
      className="mx-3.5 mt-3 flex shrink-0 flex-col gap-3 rounded-xl border border-accent-border bg-surface-card p-3"
    >
      <div className="flex items-center gap-1.5">
        <PhasePill copy={copy} phase={practice.phase} />
        <span className="flex-1" />
        {translatedText && (
          <Button variant="ghost" size="icon" aria-pressed={showTranslation} aria-label={translationLabel} title={translationLabel} onClick={() => setShowTranslation(!showTranslation)}>
            <Languages className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        )}
        <Button variant="secondary" size="sm" onClick={practice.leave}>
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          {copy.leave}
        </Button>
      </div>
      <PracticeText practice={practice} />
      {showTranslation && translatedText && (
        <p className="m-0 text-[13px] leading-relaxed font-medium break-words text-accent-ink">{translatedText}</p>
      )}
      <PracticeControls locale={props.locale} copy={copy} practice={practice} />
    </section>
  );
}
