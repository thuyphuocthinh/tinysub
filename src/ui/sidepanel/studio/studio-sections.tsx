import { FileAudio, FileVideo, X } from 'lucide-react';
import type { ReactElement, RefObject } from 'react';
import { formatFileSize } from '../../../domain/file-cue-builder';
import type { AppMessages } from '../../../domain/i18n';
import type { StudioSource } from '../../../domain/studio-draft';
import { getLanguagePack, type TinyAsrLanguageCode } from '../../../domain/tinyasr.types';
import type { FileJobProgress } from '../../../engine/file-transcriber.client';
import { Button } from '../../components/button';
import { InlineAlert } from '../../components/inline-alert';

function formatStageLabel(progress: FileJobProgress, copy: AppMessages['studio']): string {
  switch (progress.stage) {
    case 'decoding':
      return copy.stageDecoding(progress.percent);
    case 'loading':
      return copy.stageLoading;
    case 'detecting':
      return copy.stageDetecting;
    case 'transcribing':
      return copy.stageTranscribing(progress.percent);
    case 'translating':
      return copy.stageTranslating(progress.translatedDone ?? 0, progress.translatedTotal ?? 0);
  }
}

export function StudioFileBanner(props: {
  readonly source: StudioSource;
  readonly detectedLang: TinyAsrLanguageCode | null;
  readonly changeLabel: string;
  readonly disabled: boolean;
  readonly onReset: () => void;
}): ReactElement {
  const Icon = props.source.isVideo ? FileVideo : FileAudio;
  return (
    <div className="flex min-w-0 shrink-0 items-center gap-2 rounded-xl border border-border-subtle bg-surface-card px-2.5 py-2">
      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-accent-border bg-accent-soft text-accent-ink">
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="m-0 truncate text-xs font-semibold text-ink-primary">{props.source.name}</p>
        <div className="flex items-center gap-1.5 text-[11px] text-ink-muted tabular-nums">
          <span>{formatFileSize(props.source.size)}</span>
          {props.detectedLang && (
            <span
              translate="no"
              className="rounded border border-border-subtle bg-surface-subtle px-1 text-[10px] font-bold text-ink-secondary"
            >
              {getLanguagePack(props.detectedLang).badge}
            </span>
          )}
        </div>
      </div>
      <Button
        variant="ghost"
        size="sm"
        className="shrink-0 px-2 text-[11px]"
        disabled={props.disabled}
        onClick={props.onReset}
      >
        {props.changeLabel}
      </Button>
    </div>
  );
}

export function StudioMediaPlayer(props: {
  readonly mediaUrl: string;
  readonly isVideo: boolean;
  readonly mediaRef: RefObject<HTMLMediaElement | null>;
  readonly onTimeUpdate: (seconds: number) => void;
}): ReactElement {
  if (props.isVideo) {
    return (
      <video
        ref={props.mediaRef as RefObject<HTMLVideoElement | null>}
        src={props.mediaUrl}
        controls
        playsInline
        onTimeUpdate={(ev) => props.onTimeUpdate(ev.currentTarget.currentTime)}
        className="max-h-36 w-full shrink-0 rounded-xl border border-border-subtle bg-black"
      />
    );
  }
  return (
    <audio
      ref={props.mediaRef as RefObject<HTMLAudioElement | null>}
      src={props.mediaUrl}
      controls
      onTimeUpdate={(ev) => props.onTimeUpdate(ev.currentTarget.currentTime)}
      className="h-9 w-full shrink-0"
    />
  );
}

export function StudioProgressCard(props: {
  readonly progress: FileJobProgress;
  readonly copy: AppMessages['studio'];
  readonly onCancel: () => void;
}): ReactElement {
  const determinate = props.progress.stage !== 'loading' && props.progress.stage !== 'detecting';
  const widthPct = determinate ? Math.max(4, Math.min(100, props.progress.percent)) : 35;

  return (
    <div className="flex shrink-0 flex-col gap-2 rounded-xl border border-accent-border bg-accent-soft/50 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-accent-ink tabular-nums">
          {formatStageLabel(props.progress, props.copy)}
        </span>
        <Button variant="ghost" size="sm" onClick={props.onCancel} className="h-6 px-2 text-[11px]">
          {props.copy.cancelButton}
        </Button>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
        <div
          className={
            determinate
              ? 'h-full rounded-full bg-accent-solid transition-[width] duration-200 ease-out'
              : 'h-full animate-pulse rounded-full bg-accent-solid/75'
          }
          style={{ width: `${widthPct}%` }}
        />
      </div>
    </div>
  );
}

export function StudioConfirm(props: {
  readonly copy: AppMessages['studio'];
  readonly onProceed: () => void;
  readonly onKeep: () => void;
}): ReactElement {
  return (
    <InlineAlert tone="warning">
      <span className="block">{props.copy.confirmOverwrite}</span>
      <span className="mt-2 flex gap-2">
        <Button variant="secondary" size="sm" onClick={props.onKeep}>{props.copy.confirmKeep}</Button>
        <Button variant="ghost" size="sm" onClick={props.onProceed}>{props.copy.confirmProceed}</Button>
      </span>
    </InlineAlert>
  );
}

export function StudioAlerts(props: {
  readonly errorMessage: string | null;
  readonly noticeMessage: string | null;
  readonly dismissLabel: string;
  readonly onDismissNotice: () => void;
}): ReactElement | null {
  if (!props.errorMessage && !props.noticeMessage) return null;
  return (
    <>
      {props.errorMessage && (
        <InlineAlert tone="error">{props.errorMessage}</InlineAlert>
      )}
      {props.noticeMessage && (
        <div className="flex shrink-0 items-center gap-1.5">
          <InlineAlert tone="warning" className="flex-1">
            {props.noticeMessage}
          </InlineAlert>
          <Button
            variant="ghost"
            size="icon"
            aria-label={props.dismissLabel}
            onClick={props.onDismissNotice}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      )}
    </>
  );
}
