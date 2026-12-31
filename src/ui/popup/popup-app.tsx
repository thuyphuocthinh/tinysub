import { Captions, Play, Square } from 'lucide-react';
import type { ReactElement } from 'react';
import {
  LANGUAGE_PACKS,
  type SubtitleBackdropStyle,
  type SubtitleSessionStatus,
  type TinyAsrLanguageCode,
  type TinySubSettings,
} from '../../domain/tinyasr.types';
import { Button } from '../components/button';
import { InlineAlert } from '../components/inline-alert';
import { SegmentedGroup, type SegmentedOption } from '../components/segmented-group';
import { Select, type SelectOption } from '../components/select';
import { cn } from '../lib/cn';
import { usePopupSession } from './use-popup-session';

const LANGUAGE_OPTIONS: readonly SelectOption<TinyAsrLanguageCode>[] = LANGUAGE_PACKS.map(
  (pack) => ({
    value: pack.code,
    label: pack.label,
    badge: pack.badge,
  }),
);

const FONT_SIZE_OPTIONS: readonly SegmentedOption<number>[] = [
  { value: 16, label: 'Nhỏ' },
  { value: 20, label: 'Vừa' },
  { value: 24, label: 'Lớn' },
  { value: 28, label: 'Rất lớn' },
];

const BACKDROP_OPTIONS: readonly SegmentedOption<SubtitleBackdropStyle>[] = [
  { value: 'glass', label: 'Kính mờ' },
  { value: 'solid', label: 'Nền tối' },
  { value: 'outline', label: 'Viền chữ' },
];

interface StatusBadgeStyle {
  readonly label: string;
  readonly pillClass: string;
  readonly dotClass: string;
}

const STATUS_STYLES: Readonly<Record<SubtitleSessionStatus, StatusBadgeStyle>> = {
  idle: {
    label: 'Sẵn sàng',
    pillClass: 'bg-surface-subtle text-ink-muted border-border-subtle',
    dotClass: 'bg-ink-muted/60',
  },
  loading: {
    label: 'Đang tải…',
    pillClass: 'bg-accent-soft text-accent-ink border-accent-border',
    dotClass: 'bg-accent-ring animate-pulse',
  },
  listening: {
    label: 'Đang nghe',
    pillClass: 'bg-accent-soft text-accent-ink border-accent-border',
    dotClass: 'bg-accent-ring animate-pulse',
  },
  error: {
    label: 'Lỗi',
    pillClass: 'bg-danger-soft text-danger-ink border-danger-border',
    dotClass: 'bg-danger-solid',
  },
};

function StatusPill({ status }: { readonly status: SubtitleSessionStatus }): ReactElement {
  const style = STATUS_STYLES[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold',
        style.pillClass,
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', style.dotClass)} aria-hidden="true" />
      <span>{style.label}</span>
    </span>
  );
}

function PopupHeader({ status }: { readonly status: SubtitleSessionStatus }): ReactElement {
  return (
    <header className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-accent-border bg-accent-soft text-accent-ink">
          <Captions className="h-4 w-4" aria-hidden="true" />
        </span>
        <h1 translate="no" className="text-[15px] font-bold tracking-tight text-ink-primary">
          TinySub
        </h1>
      </div>
      <StatusPill status={status} />
    </header>
  );
}

interface PopupSettingsCardProps {
  readonly settings: TinySubSettings;
  readonly lockLanguage: boolean;
  readonly onUpdate: (patch: Partial<TinySubSettings>) => void;
}

function PopupSettingsCard({
  settings,
  lockLanguage,
  onUpdate,
}: PopupSettingsCardProps): ReactElement {
  return (
    <section
      aria-label="Cấu hình phụ đề"
      className="flex flex-col gap-3.5 rounded-2xl border border-border-subtle bg-surface-card p-3.5 shadow-xs"
    >
      <Select
        label="Ngôn ngữ trong video"
        options={LANGUAGE_OPTIONS}
        value={settings.lang}
        disabled={lockLanguage}
        searchPlaceholder="Tìm ngôn ngữ…"
        emptyLabel="Không tìm thấy ngôn ngữ phù hợp"
        onChange={(lang) => onUpdate({ lang })}
      />
      <SegmentedGroup
        label="Cỡ chữ phụ đề"
        valueLabel={`${settings.fontSizePx}px`}
        options={FONT_SIZE_OPTIONS}
        value={settings.fontSizePx}
        onChange={(fontSizePx) => onUpdate({ fontSizePx })}
      />
      <SegmentedGroup
        label="Kiểu nền phụ đề"
        options={BACKDROP_OPTIONS}
        value={settings.backdrop}
        onChange={(backdrop) => onUpdate({ backdrop })}
      />
    </section>
  );
}

function ActionButtonContent({ runningHere }: { readonly runningHere: boolean }): ReactElement {
  if (runningHere) {
    return (
      <>
        <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
        <span>Dừng phụ đề</span>
      </>
    );
  }
  return (
    <>
      <Play className="h-4 w-4 fill-current" aria-hidden="true" />
      <span>Bật phụ đề trực tiếp</span>
    </>
  );
}

export function PopupApp(): ReactElement {
  const {
    activeTabId,
    settings,
    displayStatus,
    runningHere,
    errorMessage,
    busy,
    updateSettings,
    toggleSubtitles,
  } = usePopupSession();

  return (
    <main className="flex w-[340px] flex-col gap-3.5 bg-surface-page p-4 text-ink-primary">
      <PopupHeader status={displayStatus} />
      <PopupSettingsCard
        settings={settings}
        lockLanguage={runningHere}
        onUpdate={(patch) => {
          void updateSettings(patch);
        }}
      />
      {displayStatus === 'error' && errorMessage && (
        <InlineAlert tone="error">{errorMessage}</InlineAlert>
      )}
      {displayStatus === 'loading' && <InlineAlert tone="loading">Đang tải…</InlineAlert>}
      <Button
        variant={runningHere ? 'danger' : 'primary'}
        fullWidth
        disabled={busy || activeTabId === null}
        onClick={() => {
          void toggleSubtitles();
        }}
      >
        <ActionButtonContent runningHere={runningHere} />
      </Button>
    </main>
  );
}
