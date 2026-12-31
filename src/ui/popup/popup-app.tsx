import { Captions, Download, PanelRightOpen, Play, Square } from 'lucide-react';
import type { ReactElement } from 'react';
import {
  getLanguagePack,
  LANGUAGE_PACKS,
  type SubtitleBackdropStyle,
  type SubtitleSessionStatus,
  type TinyAsrInputLanguage,
  type TinyAsrLanguageCode,
  type TinySubSettings,
  type TranslationState,
  type TranslationTargetLanguage,
} from '../../domain/tinyasr.types';
import { Button } from '../components/button';
import { InlineAlert } from '../components/inline-alert';
import { SegmentedGroup, type SegmentedOption } from '../components/segmented-group';
import { Select, type SelectOption } from '../components/select';
import { StatusPill } from '../components/status-pill';
import { usePopupSession } from './use-popup-session';

const LANGUAGE_OPTIONS: readonly SelectOption<TinyAsrInputLanguage>[] = [
  { value: 'auto', label: 'Tự động nhận diện (Auto)', badge: 'AUTO' },
  ...LANGUAGE_PACKS.map((pack) => ({
    value: pack.code,
    label: pack.label,
    badge: pack.badge,
  })),
];

const TRANSLATE_OPTIONS: readonly SelectOption<TranslationTargetLanguage>[] = [
  { value: 'off', label: 'Tắt dịch (Ngôn ngữ gốc)', badge: 'OFF' },
  ...LANGUAGE_PACKS.map((pack) => ({
    value: pack.code,
    label: pack.label,
    badge: pack.badge,
  })),
];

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
      className="flex flex-col gap-3 rounded-2xl border border-border-subtle bg-surface-card p-3.5 shadow-xs"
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
      <Select
        label="Dịch song ngữ (trên máy)"
        options={TRANSLATE_OPTIONS}
        value={settings.translateTo}
        searchPlaceholder="Chọn ngôn ngữ dịch…"
        emptyLabel="Không tìm thấy ngôn ngữ phù hợp"
        onChange={(translateTo) => onUpdate({ translateTo })}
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

function PopupNotices(props: {
  readonly displayStatus: SubtitleSessionStatus;
  readonly errorMessage: string | null;
  readonly localNotice: string | null;
  readonly translationState: TranslationState;
  readonly preparingTranslation: boolean;
  readonly detectedLang: TinyAsrLanguageCode | null;
  readonly onDownloadPack: () => void;
}): ReactElement | null {
  if (props.displayStatus === 'error' && props.errorMessage) {
    return <InlineAlert tone="error">{props.errorMessage}</InlineAlert>;
  }
  if (props.displayStatus === 'loading' || props.preparingTranslation) {
    return <InlineAlert tone="loading">Đang tải…</InlineAlert>;
  }
  if (props.localNotice || props.translationState === 'unavailable') {
    return (
      <InlineAlert tone="warning">
        {props.localNotice ?? 'Trình duyệt hiện chưa hỗ trợ dịch ngoại tuyến cho cặp ngôn ngữ này.'}
      </InlineAlert>
    );
  }
  if (props.translationState === 'needs_download' && props.detectedLang) {
    return (
      <Button variant="soft" size="sm" fullWidth onClick={props.onDownloadPack}>
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Tải gói dịch cho {getLanguagePack(props.detectedLang).label}</span>
      </Button>
    );
  }
  return null;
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
  const session = usePopupSession();

  const openSidePanel = (): void => {
    if (session.activeWindowId === null) return;
    void chrome.sidePanel.open({ windowId: session.activeWindowId });
  };

  return (
    <main className="flex w-[340px] flex-col gap-3 bg-surface-page p-4 text-ink-primary">
      <PopupHeader status={session.displayStatus} />
      <PopupSettingsCard
        settings={session.settings}
        lockLanguage={session.runningHere}
        onUpdate={(patch) => {
          void session.updateSettings(patch);
        }}
      />
      <PopupNotices
        displayStatus={session.displayStatus}
        errorMessage={session.errorMessage}
        localNotice={session.localNotice}
        translationState={session.translationState}
        preparingTranslation={session.preparingTranslation}
        detectedLang={session.detectedLang}
        onDownloadPack={() => {
          void session.downloadTranslationPack();
        }}
      />
      <div className="flex flex-col gap-2">
        <Button
          variant={session.runningHere ? 'danger' : 'primary'}
          fullWidth
          disabled={session.busy || session.activeTabId === null}
          onClick={() => {
            void session.toggleSubtitles();
          }}
        >
          <ActionButtonContent runningHere={session.runningHere} />
        </Button>
        <Button
          variant="secondary"
          fullWidth
          disabled={session.activeWindowId === null}
          onClick={openSidePanel}
        >
          <PanelRightOpen className="h-4 w-4" aria-hidden="true" />
          <span>Mở lịch sử &amp; ghi chú</span>
        </Button>
      </div>
    </main>
  );
}
