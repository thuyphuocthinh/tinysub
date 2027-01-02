import { Play, Square } from 'lucide-react';
import type { ReactElement } from 'react';
import { getMessages, type AppMessages } from '../../domain/i18n';
import { Button } from '../components/button';
import type { SidePanelTranscriptState } from './use-sidepanel-transcript';
import type { SubtitleSwitch } from './use-subtitle-switch';

function startLabel(messages: AppMessages, session: SidePanelTranscriptState): string {
  if (session.status === 'error') return messages.session.retryButton;
  return session.record.cues.length > 0 ? messages.session.continueSubtitles : messages.popup.startButton;
}

/** Bật, dừng phụ đề ngay tại đây, khỏi mở lại biểu tượng trên thanh công cụ. */
export function SubtitleSwitchButton(props: {
  readonly session: SidePanelTranscriptState;
  readonly control: SubtitleSwitch;
}): ReactElement {
  const { session, control } = props;
  const messages = getMessages(session.locale);
  const onClick = (): void => void control.toggle();
  if (control.running) {
    return (
      <Button variant="secondary" size="sm" className="h-7 shrink-0 px-2.5" disabled={control.busy} title={messages.popup.stopButton} onClick={onClick}>
        <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
        <span>{messages.session.stopShort}</span>
      </Button>
    );
  }
  return (
    <Button size="sm" fullWidth className="h-9" disabled={control.busy} onClick={onClick}>
      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
      <span>{startLabel(messages, session)}</span>
    </Button>
  );
}
