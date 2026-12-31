import { Download, Play, RotateCcw, Sparkles } from 'lucide-react';
import { useEffect, useMemo, type ReactElement } from 'react';
import { STUDIO_ACCEPTED_EXTENSIONS } from '../../../domain/file-cue-builder';
import { getMessages, type AppMessages } from '../../../domain/i18n';
import {
  getLanguagePack,
  LANGUAGE_PACKS,
  type AppLocale,
  type TinyAsrInputLanguage,
  type TranslationMode,
  type TranslationTargetLanguage,
} from '../../../domain/tinyasr.types';
import { Button } from '../../components/button';
import { EmptyState } from '../../components/empty-state';
import { FileDropzone } from '../../components/file-dropzone';
import { InlineSegmentedSwitch, type SegmentedOption } from '../../components/segmented-group';
import { Select, type SelectOption } from '../../components/select';
import { ExportBar } from '../export-bar';
import { StudioCueCard } from './studio-cue-card';
import {
  StudioAlerts,
  StudioFileBanner,
  StudioMediaPlayer,
  StudioProgressCard,
} from './studio-sections';
import { useFileStudio, type FileStudioState } from './use-file-studio';

const ACCEPT_STRING = `audio/*,video/*,${STUDIO_ACCEPTED_EXTENSIONS.join(',')}`;

function buildModeOptions(popupCopy: AppMessages['popup']): readonly SegmentedOption<TranslationMode>[] {
  return [
    { value: 'fast', label: popupCopy.translationModeFastShort, title: popupCopy.translationModeFast },
    { value: 'ai', label: popupCopy.translationModeAiShort, title: popupCopy.translationModeAi },
  ];
}

function buildStudioSelectOptions(popupCopy: AppMessages['popup']) {
  const langOpts: readonly SelectOption<TinyAsrInputLanguage>[] = [
    { value: 'auto', label: popupCopy.autoLangLabel, badge: 'AUTO' },
    ...LANGUAGE_PACKS.map((p) => ({ value: p.code, label: p.label, badge: p.badge })),
  ];
  const transOpts: readonly SelectOption<TranslationTargetLanguage>[] = [
    { value: 'off', label: popupCopy.translateOffLabel, badge: 'OFF' },
    ...LANGUAGE_PACKS.map((p) => ({ value: p.code, label: p.label, badge: p.badge })),
  ];
  return { langOpts, transOpts, modeOpts: buildModeOptions(popupCopy) };
}

function StudioConfigControls(props: {
  readonly locale: AppLocale;
  readonly lang: TinyAsrInputLanguage;
  readonly translateTo: TranslationTargetLanguage;
  readonly translationMode: TranslationMode;
  readonly onLangChange: (lang: TinyAsrInputLanguage) => void;
  readonly onTranslateChange: (target: TranslationTargetLanguage) => void;
  readonly onModeChange: (mode: TranslationMode) => void;
  readonly onStart: () => void;
}): ReactElement {
  const messages = getMessages(props.locale);
  const popupCopy = messages.popup;
  const opts = useMemo(() => buildStudioSelectOptions(popupCopy), [popupCopy]);
  let modePill: ReactElement | undefined;
  if (props.translateTo !== 'off') {
    modePill = (
      <InlineSegmentedSwitch
        ariaLabel={popupCopy.translationModeLabel}
        options={opts.modeOpts}
        value={props.translationMode}
        onChange={props.onModeChange}
      />
    );
  }

  return (
    <div className="flex shrink-0 flex-col gap-2.5 rounded-xl border border-border-subtle bg-surface-card p-3">
      <Select label={popupCopy.videoLangLabel} options={opts.langOpts} value={props.lang} searchPlaceholder={popupCopy.searchLangPlaceholder} emptyLabel={popupCopy.noLangMatch} onChange={props.onLangChange} />
      <Select label={popupCopy.translateLabel} labelAction={modePill} options={opts.transOpts} value={props.translateTo} searchPlaceholder={popupCopy.searchTargetPlaceholder} emptyLabel={popupCopy.noLangMatch} onChange={props.onTranslateChange} />
      <Button variant="primary" fullWidth onClick={props.onStart}>
        <Play className="h-4 w-4 fill-current" aria-hidden="true" />
        <span>{messages.studio.startButton}</span>
      </Button>
    </div>
  );
}

function StudioReadyToolbar(props: {
  readonly locale: AppLocale;
  readonly studio: FileStudioState;
}): ReactElement | null {
  const { locale, studio } = props;
  const messages = getMessages(locale);
  const copy = messages.studio;
  const popupCopy = messages.popup;
  const modeOptions = useMemo(() => buildModeOptions(popupCopy), [popupCopy]);
  if (studio.phase !== 'ready') return null;

  const canSwitchTranslation =
    studio.detectedLang !== null &&
    studio.translateTo !== 'off' &&
    studio.translateTo !== studio.detectedLang;

  return (
    <>
      {studio.translationState === 'needs_download' && studio.detectedLang && (
        <Button
          variant="soft"
          size="sm"
          fullWidth
          className="h-auto min-h-9 shrink-0 px-3.5 py-2 text-left leading-snug whitespace-normal"
          onClick={() => void studio.downloadAndTranslateExisting()}
        >
          <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            {copy.downloadAndTranslateButton(getLanguagePack(studio.detectedLang).label)}
          </span>
        </Button>
      )}
      {studio.speedLabel && (
        <div className="flex min-w-0 shrink-0 flex-wrap items-center justify-between gap-1.5 px-0.5 text-[11.5px] font-medium text-ink-secondary tabular-nums">
          <span className="min-w-0 truncate">{copy.completedSummary(studio.cues.length, studio.speedLabel)}</span>
          <div className="flex shrink-0 items-center gap-1.5">
            {canSwitchTranslation && (
              <InlineSegmentedSwitch
                ariaLabel={popupCopy.translationModeLabel}
                options={modeOptions}
                value={studio.translationMode}
                onChange={(mode) => void studio.retranslateWithMode(mode)}
              />
            )}
            <Button variant="ghost" size="sm" onClick={() => void studio.startTranscription()} className="h-6 shrink-0 px-2 text-[11px]">
              <RotateCcw className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{copy.retryButton}</span>
            </Button>
          </div>
        </div>
      )}
    </>
  );
}

function StudioCueList(props: {
  readonly locale: AppLocale;
  readonly studio: FileStudioState;
}): ReactElement | null {
  const { locale, studio } = props;
  const copy = getMessages(locale).studio;
  const isProcessing = studio.phase === 'processing';

  if (studio.phase === 'ready' && studio.cues.length === 0) {
    return (
      <EmptyState icon={<Sparkles className="h-6 w-6" />} title={copy.noSpeechTitle} description={copy.noSpeechDesc} />
    );
  }
  if (studio.cues.length === 0) return null;

  return (
    <>
      <StudioReadyToolbar locale={locale} studio={studio} />
      {studio.cues.map((cue) => (
        <StudioCueCard
          key={cue.id}
          cue={cue}
          locale={locale}
          isActive={studio.currentTime >= cue.startSec && studio.currentTime < cue.endSec}
          editable={!isProcessing}
          onPlay={studio.playFrom}
          onSave={studio.editCue}
        />
      ))}
    </>
  );
}

function StudioActiveWorkspace(props: {
  readonly locale: AppLocale;
  readonly studio: FileStudioState;
}): ReactElement {
  const { locale, studio } = props;
  const copy = getMessages(locale).studio;
  const isProcessing = studio.phase === 'processing';
  if (!studio.file) {
    return (
      <FileDropzone
        accept={ACCEPT_STRING}
        title={copy.dropTitle}
        subtitle={copy.dropSubtitle}
        onFileSelected={studio.selectFile}
      />
    );
  }

  return (
    <>
      <StudioFileBanner
        file={studio.file}
        isVideo={studio.isVideo}
        detectedLang={studio.detectedLang}
        changeLabel={copy.changeFileButton}
        disabled={isProcessing}
        onReset={studio.resetFile}
      />
      {studio.mediaUrl && (
        <StudioMediaPlayer
          mediaUrl={studio.mediaUrl}
          isVideo={studio.isVideo}
          mediaRef={studio.mediaRef}
          onTimeUpdate={studio.syncMediaTime}
        />
      )}
      {studio.phase === 'idle' && (
        <StudioConfigControls
          locale={locale}
          lang={studio.lang}
          translateTo={studio.translateTo}
          translationMode={studio.translationMode}
          onLangChange={studio.setLang}
          onTranslateChange={studio.setTranslateTo}
          onModeChange={studio.setTranslationMode}
          onStart={() => void studio.startTranscription()}
        />
      )}
      {isProcessing && studio.progress && (
        <StudioProgressCard
          progress={studio.progress}
          copy={copy}
          onCancel={studio.cancelTranscription}
        />
      )}
      <StudioCueList locale={locale} studio={studio} />
    </>
  );
}

/** Luôn được giữ lại khi chuyển tab, để tệp đang xử lý và kết quả không mất. */
export function StudioPanel(props: {
  readonly locale: AppLocale;
  readonly active: boolean;
}): ReactElement {
  const studio = useFileStudio(props.locale);
  const { mediaRef } = studio;
  useEffect(() => {
    if (!props.active) mediaRef.current?.pause();
  }, [props.active, mediaRef]);
  const messages = getMessages(props.locale);

  return (
    <div hidden={!props.active} className="flex min-h-0 flex-1 flex-col overflow-x-hidden">
      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overflow-x-hidden overscroll-contain px-3.5 py-3">
        <StudioAlerts
          errorMessage={studio.errorMessage}
          noticeMessage={studio.noticeMessage}
          canRetry={Boolean(studio.file && studio.phase === 'error')}
          retryLabel={messages.studio.retryButton}
          dismissLabel={messages.sidepanel.dismissNoticeLabel}
          onRetry={() => void studio.startTranscription()}
          onDismissNotice={studio.dismissNotice}
        />
        <StudioActiveWorkspace locale={props.locale} studio={studio} />
      </div>
      {studio.cues.length > 0 && (
        <ExportBar
          cues={studio.cues}
          title={studio.file?.name.replace(/\.[^.]+$/, '') ?? 'tinysub'}
          locale={props.locale}
          bookmarksOnly={false}
          showShortcutHint={false}
        />
      )}
    </div>
  );
}
