import { AudioLines, ChevronLeft, ChevronRight, Languages, Mic, ScanText, Square, Volume2, X, type LucideIcon } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { getMessages, type AppMessages } from '../../domain/i18n';
import { PRACTICE_RATES, type PracticeRate } from '../../domain/practice';
import type { AppLocale } from '../../domain/tinyasr.types';
import { Button } from '../components/button';
import { InlineAlert } from '../components/inline-alert';
import { SegmentedGroup, type SegmentedOption } from '../components/segmented-group';
import { cn } from '../lib/cn';
import { WHOLE_LINE, type PracticeState } from './use-practice';
import type { VoiceState } from './use-voice';
import type { VoiceNotice } from './voice-take';

function toRateOptions(locale: AppLocale): readonly SegmentedOption<PracticeRate>[] {
  return PRACTICE_RATES.map((rate) => ({ value: rate, label: `${rate.toLocaleString(locale)}x` }));
}

function StatusPill({ copy, practice }: {
  readonly copy: AppMessages['practice'];
  readonly practice: PracticeState;
}): ReactElement {
  const { status } = practice.voice;
  const voiceStatus = {
    off: practice.linePlaying ? { icon: Volume2, label: copy.linePlaying } : { icon: Mic, label: copy.title },
    opening: { icon: Mic, label: copy.opening },
    recording: { icon: Mic, label: copy.recording },
    playing: { icon: AudioLines, label: copy.voicePlaying },
  };
  const { icon: Icon, label } = voiceStatus[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold',
        status === 'recording'
          ? 'border-transparent bg-danger-solid text-danger-on-solid'
          : 'border-border-subtle bg-surface-subtle text-ink-secondary',
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {label}
    </span>
  );
}

/** Câu dài: hiện trọn câu cho đủ ngữ cảnh, đoạn đang luyện đậm hơn phần còn lại. */
function PracticeText({ practice }: { readonly practice: PracticeState }): ReactElement | null {
  const { target } = practice;
  if (!target) return null;
  const whole = target.part === WHOLE_LINE;
  return (
    <p className="m-0 text-lg leading-relaxed font-semibold break-words text-ink-primary">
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

function ListenButton(props: {
  readonly label: string;
  readonly icon: LucideIcon;
  readonly playing: boolean;
  readonly disabled: boolean;
  readonly onClick: () => void;
}): ReactElement {
  const Icon = props.playing ? Square : props.icon;
  return (
    <Button variant={props.playing ? 'soft' : 'secondary'} size="sm" className="px-2" aria-pressed={props.playing} disabled={props.disabled} onClick={props.onClick}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      {props.label}
    </Button>
  );
}

/** Không có gì tự chạy: thu, nghe câu gốc hay nghe giọng mình đều do người học bấm. */
function PracticeActions({ copy, practice }: {
  readonly copy: AppMessages['practice'];
  readonly practice: PracticeState;
}): ReactElement {
  const { voice } = practice;
  const recording = voice.status === 'opening' || voice.status === 'recording';
  const recordLabel = voice.hasClip ? copy.recordAgain : copy.record;
  const notices: Readonly<Record<VoiceNotice, string>> = {
    ready: copy.micReady,
    silent: copy.silent,
    denied: copy.micDenied,
    not_kept: copy.micNotKept,
    no_device: copy.micMissing,
    failed: copy.micFailed,
  };
  return (
    <>
      <Button fullWidth variant={recording ? 'danger' : 'primary'} onClick={voice.toggleRecording}>
        {recording ? <Square className="h-4 w-4 fill-current" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
        {recording ? copy.stopRecording : recordLabel}
      </Button>
      <div className="grid grid-cols-2 gap-2">
        <ListenButton label={copy.playLine} icon={Volume2} playing={practice.linePlaying} disabled={recording} onClick={practice.toggleLine} />
        <ListenButton label={copy.playVoice} icon={AudioLines} playing={voice.status === 'playing'} disabled={recording || !voice.hasClip} onClick={voice.togglePlayback} />
      </div>
      {voice.notice && <InlineAlert tone={voice.notice === 'ready' ? 'info' : 'warning'}>{notices[voice.notice]}</InlineAlert>}
    </>
  );
}

/** Không tô từ đúng sai: đo thử thì 10 từ máy không nghe ra có khoảng 6 từ người học đọc vẫn đúng. */
function HeardLine({ copy, voice }: {
  readonly copy: AppMessages['practice'];
  readonly voice: VoiceState;
}): ReactElement | null {
  const { heard, readBack } = voice;
  if (!voice.hasClip || !readBack) return null;
  if (heard.state === 'done') {
    return (
      <div className="flex flex-col gap-1 rounded-lg border border-border-subtle bg-surface-subtle px-3 py-2">
        <span className="text-xs font-semibold text-ink-secondary">{copy.heardTitle}</span>
        <p className="m-0 text-[13px] leading-relaxed break-words text-ink-primary">{heard.text || copy.heardNothing}</p>
        <span className="text-xs leading-relaxed text-ink-muted">{copy.heardNote}</span>
      </div>
    );
  }
  return (
    <>
      <Button variant="secondary" size="sm" disabled={heard.state === 'listening'} onClick={readBack}>
        <ScanText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {heard.state === 'listening' ? copy.hearing : copy.hear}
      </Button>
      {heard.state === 'failed' && <InlineAlert tone="warning">{copy.heardFailed}</InlineAlert>}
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
  // Side Panel thấp thì cả khung cuộn; để mặc định thì nút và chữ bị bóp nhỏ lại.
  return (
    <section
      aria-label={copy.title}
      className="mx-3.5 my-3 flex min-h-0 flex-col gap-3 overflow-y-auto overscroll-contain *:shrink-0 rounded-xl border border-accent-border bg-surface-card p-3"
    >
      <div className="flex items-center gap-1.5">
        <StatusPill copy={copy} practice={practice} />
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
      <PracticeActions copy={copy} practice={practice} />
      <HeardLine copy={copy} voice={practice.voice} />
      <PracticeControls locale={props.locale} copy={copy} practice={practice} />
    </section>
  );
}
