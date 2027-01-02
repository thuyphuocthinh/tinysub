import { Captions } from 'lucide-react';
import { useEffect, useState, type ReactElement } from 'react';
import { getMessages } from '../../domain/i18n';
import {
  SIDE_PANEL_WORKSPACE_KEY,
  type AppLocale,
  type SidePanelWorkspace,
  type SubtitleSessionStatus,
} from '../../domain/tinyasr.types';
import { LocaleToggle } from '../components/locale-toggle';
import { InlineSegmentedSwitch, type SegmentedOption } from '../components/segmented-group';
import { StatusPill } from '../components/status-pill';
import { ThemeToggle } from '../components/theme-toggle';

function isWorkspace(value: unknown): value is SidePanelWorkspace {
  return value === 'live' || value === 'history' || value === 'studio';
}

export function useSyncedWorkspace(): readonly [
  SidePanelWorkspace,
  (next: SidePanelWorkspace) => void,
] {
  const [workspace, setWorkspaceState] = useState<SidePanelWorkspace>('live');

  useEffect(() => {
    let disposed = false;
    void chrome.storage.session.get(SIDE_PANEL_WORKSPACE_KEY).then((stored) => {
      const saved = stored[SIDE_PANEL_WORKSPACE_KEY];
      if (!disposed && isWorkspace(saved)) setWorkspaceState(saved);
    });
    const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string): void => {
      if (area !== 'session') return;
      const next = changes[SIDE_PANEL_WORKSPACE_KEY]?.newValue;
      if (isWorkspace(next)) setWorkspaceState(next);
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
  readonly onWorkspaceChange: (mode: SidePanelWorkspace) => void;
  readonly onToggleLocale: () => void;
}): ReactElement {
  const { sidepanel: copy, history } = getMessages(props.locale);
  const showsLiveSession = props.workspace !== 'studio';
  const workspaceOptions: readonly SegmentedOption<SidePanelWorkspace>[] = [
    { value: 'live', label: copy.modeLive },
    { value: 'history', label: history.title },
    { value: 'studio', label: copy.modeStudio },
  ];

  return (
    <header className="flex flex-col gap-2 border-b border-border-subtle bg-surface-card px-3.5 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-accent-border bg-accent-soft text-accent-ink">
            <Captions className="h-4 w-4" aria-hidden="true" />
          </span>
          {/* Hẹp thì nhường chỗ cho trạng thái; Chrome đã ghi tên TinySub ngay phía trên. */}
          <h1 translate="no" className="m-0 max-[379px]:sr-only text-sm font-bold tracking-tight text-ink-primary">
            TinySub
          </h1>
          {showsLiveSession && props.languageChip && (
            <span translate="no" className="whitespace-nowrap rounded-md border border-border-subtle bg-surface-subtle px-1.5 py-0.5 text-[10px] font-bold text-ink-secondary">
              {props.languageChip}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <ThemeToggle locale={props.locale} />
          <LocaleToggle locale={props.locale} onToggle={props.onToggleLocale} />
          {showsLiveSession && <StatusPill status={props.status} locale={props.locale} />}
        </div>
      </div>

      <InlineSegmentedSwitch stretch ariaLabel="TinySub" options={workspaceOptions} value={props.workspace} onChange={props.onWorkspaceChange} />
    </header>
  );
}
