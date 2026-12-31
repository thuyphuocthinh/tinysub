import { FileText, PanelRightOpen, Play, RotateCw, Square } from 'lucide-react';
import { useEffect, useState, type ReactElement } from 'react';
import { getMessages } from '../../domain/i18n';
import type { AppLocale, SidePanelWorkspace } from '../../domain/tinyasr.types';
import { Button } from '../components/button';
import type { PopupSessionState } from './use-popup-session';

const TOGGLE_COMMAND = 'toggle-subtitles';
const SHORTCUTS_PAGE = 'chrome://extensions/shortcuts';

function MainActionContent({ session }: { readonly session: PopupSessionState }): ReactElement {
  const messages = getMessages(session.settings.locale);
  if (session.runningHere) {
    return (
      <>
        <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
        <span>{messages.popup.stopButton}</span>
      </>
    );
  }
  if (session.displayStatus === 'error') {
    return (
      <>
        <RotateCw className="h-4 w-4" aria-hidden="true" />
        <span>{messages.session.retryButton}</span>
      </>
    );
  }
  const label = session.runningElsewhere ? messages.session.moveHere : messages.popup.startButton;
  return (
    <>
      <Play className="h-4 w-4 fill-current" aria-hidden="true" />
      <span>{label}</span>
    </>
  );
}

/** Đọc phím đang gán thật, vì người dùng có thể đã đổi hoặc phím bị extension khác chiếm. */
function useToggleShortcut(): string | null {
  const [shortcut, setShortcut] = useState<string | null>(null);
  useEffect(() => {
    let disposed = false;
    void chrome.commands.getAll().then((commands) => {
      const found = commands.find((item) => item.name === TOGGLE_COMMAND);
      if (!disposed) setShortcut(found?.shortcut ?? '');
    });
    return () => {
      disposed = true;
    };
  }, []);
  return shortcut;
}

function ShortcutHint({ locale }: { readonly locale: AppLocale }): ReactElement {
  const shortcut = useToggleShortcut();
  const copy = getMessages(locale).session;
  return (
    <div className="flex min-h-6 items-center justify-between gap-2 text-[11px] text-ink-secondary">
      {shortcut === '' && <span>{copy.shortcutMissing}</span>}
      {shortcut !== '' && (
        <span>
          <kbd translate="no" className="rounded border border-border-strong bg-surface-subtle px-1 py-0.5 font-mono text-[10px] text-ink-primary">
            {shortcut ?? 'Alt+Shift+S'}
          </kbd>{' '}
          {copy.shortcutHint}
        </span>
      )}
      <Button
        variant="ghost"
        size="none"
        className="h-6 px-1.5 text-[11px]"
        onClick={() => void chrome.tabs.create({ url: SHORTCUTS_PAGE })}
      >
        {copy.changeShortcut}
      </Button>
    </div>
  );
}

export function PopupFooterActions(props: {
  readonly session: PopupSessionState;
  readonly onOpenWorkspace: (workspace: SidePanelWorkspace) => void;
}): ReactElement {
  const { session, onOpenWorkspace } = props;
  const { settings, runningHere, activeTabId, activeWindowId, busy } = session;
  const copy = getMessages(settings.locale).popup;
  return (
    <div className="flex flex-col gap-2">
      <Button
        variant={runningHere ? 'danger' : 'primary'}
        fullWidth
        disabled={busy || activeTabId === null}
        onClick={() => void session.toggleSubtitles()}
      >
        <MainActionContent session={session} />
      </Button>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" size="sm" className="h-9" disabled={activeWindowId === null} onClick={() => onOpenWorkspace('live')}>
          <PanelRightOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{copy.openHistoryButton}</span>
        </Button>
        <Button variant="secondary" size="sm" className="h-9" disabled={activeWindowId === null} onClick={() => onOpenWorkspace('studio')}>
          <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{copy.openStudioButton}</span>
        </Button>
      </div>
      <ShortcutHint locale={settings.locale} />
    </div>
  );
}
