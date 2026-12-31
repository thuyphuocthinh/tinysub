import { Captions, History, Trash2 } from 'lucide-react';
import { useEffect, useState, type ReactElement } from 'react';
import { getMessages } from '../../domain/i18n';
import {
  SIDE_PANEL_WORKSPACE_KEY,
  type AppLocale,
  type SidePanelWorkspace,
  type SubtitleSessionStatus,
} from '../../domain/tinyasr.types';
import { Button } from '../components/button';
import { LocaleToggle } from '../components/locale-toggle';
import { InlineSegmentedSwitch, type SegmentedOption } from '../components/segmented-group';
import { StatusPill } from '../components/status-pill';

export function useSyncedWorkspace(): readonly [
  SidePanelWorkspace,
  (next: SidePanelWorkspace) => void,
] {
  const [workspace, setWorkspaceState] = useState<SidePanelWorkspace>('live');

  useEffect(() => {
    let disposed = false;
    void chrome.storage.session.get(SIDE_PANEL_WORKSPACE_KEY).then((stored) => {
      const saved = stored[SIDE_PANEL_WORKSPACE_KEY];
      if (!disposed && (saved === 'live' || saved === 'studio')) setWorkspaceState(saved);
    });
    const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string): void => {
      if (area !== 'session') return;
      const next = changes[SIDE_PANEL_WORKSPACE_KEY]?.newValue;
      if (next === 'live' || next === 'studio') setWorkspaceState(next);
    };
    chrome.storage.onChanged.addListener(onChanged);
    return () => {
      disposed = true;
      chrome.storage.onChanged.removeListener(onChanged);
    };
  }, []);

  const setWorkspace = (next: SidePanelWorkspace): void => {
    setWorkspaceState(next);
    void chrome.storage.session.set({ [SIDE_PANEL_WORKSPACE_KEY]: next });
  };

  return [workspace, setWorkspace];
}

export function SidePanelHeader(props: {
  readonly locale: AppLocale;
  readonly workspace: SidePanelWorkspace;
  readonly status: SubtitleSessionStatus;
  readonly languageChip: string | null;
  readonly hasCues: boolean;
  readonly historyOpen: boolean;
  readonly onToggleHistory: () => void;
  readonly onWorkspaceChange: (mode: SidePanelWorkspace) => void;
  readonly onToggleLocale: () => void;
  readonly onClear: () => void;
}): ReactElement {
  const { sidepanel: copy, history } = getMessages(props.locale);
  const isLive = props.workspace === 'live';
  const workspaceOptions: readonly SegmentedOption<SidePanelWorkspace>[] = [
    { value: 'live', label: copy.modeLive },
    { value: 'studio', label: copy.modeStudio },
  ];

  return (
    <header className="flex flex-col gap-2 border-b border-border-subtle bg-surface-card px-3.5 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-accent-border bg-accent-soft text-accent-ink">
            <Captions className="h-4 w-4" aria-hidden="true" />
          </span>
          <h1 translate="no" className="m-0 text-sm font-bold tracking-tight text-ink-primary">
            TinySub
          </h1>
          {props.workspace === 'live' && props.languageChip && (
            <span translate="no" className="rounded-md border border-border-subtle bg-surface-subtle px-1.5 py-0.5 text-[10px] font-bold text-ink-secondary">
              {props.languageChip}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <LocaleToggle locale={props.locale} onToggle={props.onToggleLocale} />
          {isLive && <StatusPill status={props.status} locale={props.locale} />}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <InlineSegmentedSwitch ariaLabel="Workspace" options={workspaceOptions} value={props.workspace} onChange={props.onWorkspaceChange} />
        {isLive && (
          <div className="flex items-center gap-1">
            <Button variant={props.historyOpen ? 'soft' : 'ghost'} size="icon" aria-pressed={props.historyOpen} onClick={props.onToggleHistory} aria-label={history.openLabel} title={history.openLabel}>
              <History className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button variant="ghost" size="icon" disabled={!props.hasCues || props.historyOpen} onClick={props.onClear} aria-label={copy.clearTranscriptLabel} title={copy.clearTranscriptLabel}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        )}
      </div>
    </header>
  );
}
