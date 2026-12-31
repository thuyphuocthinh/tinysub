import { Download } from 'lucide-react';
import type { ReactElement } from 'react';
import { getMessages } from '../../domain/i18n';
import {
  getLanguagePack,
  isRunningStatus,
  type TranslationState,
} from '../../domain/tinyasr.types';
import { Button } from '../components/button';
import { DownloadNotice } from '../components/download-notice';
import { HiddenSubtitlesNotice } from '../components/hidden-subtitles-notice';
import { InlineAlert } from '../components/inline-alert';
import { WaitingSpeechNotice } from '../components/waiting-speech-notice';
import type { PopupSessionState } from './use-popup-session';

function RunningElsewhereNotice(props: { readonly session: PopupSessionState }): ReactElement {
  const { otherTabTitle, settings, goToRunningTab } = props.session;
  const copy = getMessages(settings.locale).session;
  return (
    <InlineAlert
      tone="info"
      action={
        <Button variant="soft" size="sm" onClick={() => void goToRunningTab()}>
          {copy.goToTab}
        </Button>
      }
    >
      <span className="line-clamp-2">{copy.runningElsewhere(otherTabTitle || copy.otherTab)}</span>
    </InlineAlert>
  );
}

function TranslationNotice(props: {
  readonly session: PopupSessionState;
  readonly state: TranslationState;
}): ReactElement | null {
  const { settings, localNotice, detectedLang, downloadTranslationPack } = props.session;
  const copy = getMessages(settings.locale).popup;
  if (localNotice || props.state === 'unavailable') {
    return <InlineAlert tone="warning">{localNotice ?? copy.translationUnavailable}</InlineAlert>;
  }
  if (props.state !== 'needs_download' || !detectedLang) return null;
  return (
    <Button
      variant="soft"
      size="sm"
      fullWidth
      className="h-auto min-h-9 shrink-0 px-3.5 py-2 text-left leading-snug whitespace-normal"
      onClick={() => void downloadTranslationPack()}
    >
      <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        {copy.downloadPackFor(getLanguagePack(detectedLang).label)}
      </span>
    </Button>
  );
}

function StatusNotice({ session }: { readonly session: PopupSessionState }): ReactElement | null {
  const { displayStatus, errorCode, preparingTranslation, settings } = session;
  const messages = getMessages(settings.locale);
  if (displayStatus === 'error' && errorCode) {
    return <InlineAlert tone="error">{messages.session.errors[errorCode]}</InlineAlert>;
  }
  if (session.download) return <DownloadNotice locale={settings.locale} progress={session.download} />;
  if (displayStatus === 'loading' || preparingTranslation) {
    return <InlineAlert tone="loading">{messages.popup.loadingCopy}</InlineAlert>;
  }
  if (displayStatus === 'detecting') return <WaitingSpeechNotice locale={settings.locale} />;
  return <TranslationNotice session={session} state={session.translationState} />;
}

export function PopupNotices({ session }: { readonly session: PopupSessionState }): ReactElement {
  const { settings, displayStatus, runningElsewhere, updateSettings } = session;
  const hidden = settings.displayMode === 'hidden' && isRunningStatus(displayStatus);
  return (
    <>
      {runningElsewhere && <RunningElsewhereNotice session={session} />}
      <StatusNotice session={session} />
      {hidden && (
        <HiddenSubtitlesNotice
          locale={settings.locale}
          onShow={() => void updateSettings({ displayMode: 'both' })}
        />
      )}
    </>
  );
}
