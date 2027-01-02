import { useEffect, type ReactElement } from 'react';
import { STUDIO_ACCEPTED_EXTENSIONS } from '../../../domain/file-cue-builder';
import { getMessages } from '../../../domain/i18n';
import type { AppLocale } from '../../../domain/tinyasr.types';
import { FileDropzone } from '../../components/file-dropzone';
import { ExportBar } from '../export-bar';
import { StudioCueList } from './studio-cue-list';
import { StudioOptionsCard } from './studio-options';
import {
  StudioAlerts,
  StudioConfirm,
  StudioFileBanner,
  StudioMediaPlayer,
  StudioProgressCard,
} from './studio-sections';
import { useFileStudio, type FileStudio } from './use-file-studio';
import { useFollowPlayback } from './use-follow-playback';

const ACCEPT_STRING = `audio/*,video/*,${STUDIO_ACCEPTED_EXTENSIONS.join(',')}`;

interface SectionProps {
  readonly locale: AppLocale;
  readonly studio: FileStudio;
}

/** Nằm ngoài phần cuộn để bấm câu nào cũng thấy video. */
function StudioTop(props: SectionProps & { readonly onTimeUpdate: (seconds: number) => void }): ReactElement | null {
  const { locale, studio } = props;
  const { source, mediaUrl, job } = studio;
  const copy = getMessages(locale).studio;
  if (!source) return null;
  return (
    <div className="flex shrink-0 flex-col gap-2 border-b border-border-subtle bg-surface-page px-3.5 py-2.5">
      <StudioFileBanner
        source={source}
        detectedLang={job.detectedLang}
        changeLabel={copy.changeFileButton}
        disabled={job.phase === 'processing'}
        onReset={studio.resetFile}
      />
      {mediaUrl && <StudioMediaPlayer mediaUrl={mediaUrl} isVideo={source.isVideo} mediaRef={studio.mediaRef} onTimeUpdate={props.onTimeUpdate} />}
      {!mediaUrl && job.phase === 'ready' && (
        <FileDropzone compact accept={ACCEPT_STRING} title={copy.attachTitle} subtitle={copy.attachHint(source.name)} onFileSelected={studio.selectFile} />
      )}
      {studio.needsConfirm && <StudioConfirm copy={copy} onProceed={studio.confirm} onKeep={studio.keepEdits} />}
    </div>
  );
}

function StudioBody({ locale, studio, activeId }: SectionProps & { readonly activeId: string | null }): ReactElement {
  const { studio: copy, sidepanel } = getMessages(locale);
  const { phase, progress, errorMessage, noticeMessage } = studio.job;
  return (
    <>
      <StudioAlerts errorMessage={errorMessage} noticeMessage={noticeMessage} dismissLabel={sidepanel.dismissNoticeLabel} onDismissNotice={studio.dismissNotice} />
      {!studio.source && <FileDropzone accept={ACCEPT_STRING} title={copy.dropTitle} subtitle={copy.dropSubtitle} onFileSelected={studio.selectFile} />}
      {studio.source && (phase === 'idle' || phase === 'error') && <StudioOptionsCard locale={locale} studio={studio} />}
      {phase === 'processing' && progress && <StudioProgressCard progress={progress} copy={copy} onCancel={studio.cancel} />}
      <StudioCueList locale={locale} studio={studio} activeId={activeId} />
    </>
  );
}

/** Luôn được giữ lại khi chuyển tab, để tệp đang xử lý và kết quả không mất. */
export function StudioPanel(props: {
  readonly locale: AppLocale;
  readonly active: boolean;
}): ReactElement {
  const studio = useFileStudio(props.locale);
  const { mediaRef, source } = studio;
  const { cues } = studio.job;
  const { listRef, activeId, syncTime } = useFollowPlayback(cues, mediaRef);
  useEffect(() => {
    if (!props.active) mediaRef.current?.pause();
  }, [props.active, mediaRef]);

  return (
    <div hidden={!props.active} className="flex min-h-0 flex-1 flex-col overflow-x-hidden">
      <StudioTop locale={props.locale} studio={studio} onTimeUpdate={syncTime} />
      <div ref={listRef} className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overflow-x-hidden overscroll-contain px-3.5 py-3">
        <StudioBody locale={props.locale} studio={studio} activeId={activeId} />
      </div>
      {cues.length > 0 && studio.job.phase !== 'processing' && (
        <ExportBar
          cues={cues}
          title={source?.name.replace(/\.[^.]+$/, '') ?? 'tinysub'}
          locale={props.locale}
          bookmarksOnly={false}
          showShortcutHint={false}
        />
      )}
    </div>
  );
}
