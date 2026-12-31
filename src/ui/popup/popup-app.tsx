import {
  Captions,
  ChevronDown,
  Download,
  PanelRightOpen,
  Play,
  SlidersHorizontal,
  Square,
} from 'lucide-react';
import { useMemo, useState, type ReactElement } from 'react';
import { getMessages, type AppMessages } from '../../domain/i18n';
import {
  getLanguagePack,
  LANGUAGE_PACKS,
  type AppLocale,
  type SubtitleBackdropStyle,
  type SubtitleSessionStatus,
  type TinyAsrInputLanguage,
  type TinyAsrLanguageCode,
  type TinySubSettings,
  type TranslationMode,
  type TranslationState,
  type TranslationTargetLanguage,
} from '../../domain/tinyasr.types';
import { Button } from '../components/button';
import { DisplayModeControl } from '../components/display-mode-control';
import { InlineAlert } from '../components/inline-alert';
import { LocaleToggle } from '../components/locale-toggle';
import {
  InlineSegmentedSwitch,
  SegmentedGroup,
  type SegmentedOption,
} from '../components/segmented-group';
import { Select, type SelectOption } from '../components/select';
import { StatusPill } from '../components/status-pill';
import { cn } from '../lib/cn';
import { usePopupSession } from './use-popup-session';

function PopupHeader(props: {
  readonly status: SubtitleSessionStatus;
  readonly locale: AppLocale;
  readonly onToggleLocale: () => void;
}): ReactElement {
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
      <div className="flex items-center gap-1">
        <LocaleToggle locale={props.locale} onToggle={props.onToggleLocale} />
        <StatusPill status={props.status} locale={props.locale} />
      </div>
    </header>
  );
}

interface PopupSettingsCardProps {
  readonly settings: TinySubSettings;
  readonly copy: AppMessages['popup'];
  readonly lockLanguage: boolean;
  readonly onUpdate: (patch: Partial<TinySubSettings>) => void;
}

function buildPopupOptions(copy: AppMessages['popup']) {
  const languageOptions: readonly SelectOption<TinyAsrInputLanguage>[] = [
    { value: 'auto', label: copy.autoLangLabel, badge: 'AUTO' },
    ...LANGUAGE_PACKS.map((pack) => ({ value: pack.code, label: pack.label, badge: pack.badge })),
  ];
  const translateOptions: readonly SelectOption<TranslationTargetLanguage>[] = [
    { value: 'off', label: copy.translateOffLabel, badge: 'OFF' },
    ...LANGUAGE_PACKS.map((pack) => ({ value: pack.code, label: pack.label, badge: pack.badge })),
  ];
  const translationModeOptions: readonly SegmentedOption<TranslationMode>[] = [
    { value: 'fast', label: copy.translationModeFastShort, title: copy.translationModeFast },
    { value: 'ai', label: copy.translationModeAiShort, title: copy.translationModeAi },
  ];
  const fontSizeOptions: readonly SegmentedOption<number>[] = [
    { value: 16, label: copy.fontSmall },
    { value: 20, label: copy.fontMedium },
    { value: 24, label: copy.fontLarge },
    { value: 28, label: copy.fontXLarge },
  ];
  const backdropOptions: readonly SegmentedOption<SubtitleBackdropStyle>[] = [
    { value: 'glass', label: copy.backdropGlass },
    { value: 'solid', label: copy.backdropSolid },
    { value: 'outline', label: copy.backdropOutline },
  ];
  return {
    languageOptions,
    translateOptions,
    translationModeOptions,
    fontSizeOptions,
    backdropOptions,
  };
}

function resolveBackdropLabel(backdrop: SubtitleBackdropStyle, copy: AppMessages['popup']): string {
  if (backdrop === 'solid') return copy.backdropSolid;
  if (backdrop === 'outline') return copy.backdropOutline;
  return copy.backdropGlass;
}

function PopupAppearanceAccordion(props: {
  readonly settings: TinySubSettings;
  readonly copy: AppMessages['popup'];
  readonly fontSizeOptions: readonly SegmentedOption<number>[];
  readonly backdropOptions: readonly SegmentedOption<SubtitleBackdropStyle>[];
  readonly onUpdate: (patch: Partial<TinySubSettings>) => void;
}): ReactElement {
  const [open, setOpen] = useState(false);
  const summary = `${props.settings.fontSizePx}px · ${resolveBackdropLabel(props.settings.backdrop, props.copy)}`;

  return (
    <div className="border-t border-border-subtle pt-2.5">
      <Button
        variant="plain"
        size="none"
        fullWidth
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="justify-between rounded-lg px-2 py-1.5 text-xs text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary"
      >
        <span className="inline-flex items-center gap-1.5 font-medium">
          <SlidersHorizontal className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
          <span>{props.copy.appearanceLabel}</span>
        </span>
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-muted tabular-nums">
          <span>{summary}</span>
          <ChevronDown
            className={cn(
              'h-3.5 w-3.5 transition-transform duration-150 ease-out',
              open ? 'rotate-180' : '',
            )}
            aria-hidden="true"
          />
        </span>
      </Button>

      {open && (
        <div className="mt-2.5 flex flex-col gap-2.5">
          <SegmentedGroup
            label={props.copy.fontSizeLabel}
            valueLabel={`${props.settings.fontSizePx}px`}
            options={props.fontSizeOptions}
            value={props.settings.fontSizePx}
            onChange={(fontSizePx) => props.onUpdate({ fontSizePx })}
          />
          <SegmentedGroup
            label={props.copy.backdropLabel}
            options={props.backdropOptions}
            value={props.settings.backdrop}
            onChange={(backdrop) => props.onUpdate({ backdrop })}
          />
        </div>
      )}
    </div>
  );
}

function PopupSettingsCard({ settings, copy, lockLanguage, onUpdate }: PopupSettingsCardProps): ReactElement {
  const opts = useMemo(() => buildPopupOptions(copy), [copy]);
  const bilingual = settings.translateTo !== 'off';
  let modePill: ReactElement | undefined;
  if (bilingual) {
    modePill = (
      <InlineSegmentedSwitch
        ariaLabel={copy.translationModeLabel}
        options={opts.translationModeOptions}
        value={settings.translationMode}
        onChange={(translationMode) => onUpdate({ translationMode })}
      />
    );
  }

  return (
    <section
      aria-label={copy.settingsAriaLabel}
      className="flex flex-col gap-3 rounded-2xl border border-border-subtle bg-surface-card p-3.5 shadow-xs"
    >
      <Select
        label={copy.videoLangLabel}
        options={opts.languageOptions}
        value={settings.lang}
        disabled={lockLanguage}
        searchPlaceholder={copy.searchLangPlaceholder}
        emptyLabel={copy.noLangMatch}
        onChange={(lang) => onUpdate({ lang })}
      />
      <Select
        label={copy.translateLabel}
        labelAction={modePill}
        options={opts.translateOptions}
        value={settings.translateTo}
        searchPlaceholder={copy.searchTargetPlaceholder}
        emptyLabel={copy.noLangMatch}
        onChange={(translateTo) => onUpdate({ translateTo })}
      />
      <DisplayModeControl
        locale={settings.locale}
        value={settings.displayMode}
        bilingual={bilingual}
        onChange={(displayMode) => onUpdate({ displayMode })}
      />
      <PopupAppearanceAccordion
        settings={settings}
        copy={copy}
        fontSizeOptions={opts.fontSizeOptions}
        backdropOptions={opts.backdropOptions}
        onUpdate={onUpdate}
      />
    </section>
  );
}

function PopupNotices(props: {
  readonly copy: AppMessages['popup'];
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
    return <InlineAlert tone="loading">{props.copy.loadingCopy}</InlineAlert>;
  }
  if (props.localNotice || props.translationState === 'unavailable') {
    return (
      <InlineAlert tone="warning">{props.localNotice ?? props.copy.translationUnavailable}</InlineAlert>
    );
  }
  if (props.translationState === 'needs_download' && props.detectedLang) {
    return (
      <Button variant="soft" size="sm" fullWidth onClick={props.onDownloadPack}>
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{props.copy.downloadPackFor(getLanguagePack(props.detectedLang).label)}</span>
      </Button>
    );
  }
  return null;
}

function ActionButtonContent(props: {
  readonly runningHere: boolean;
  readonly copy: AppMessages['popup'];
}): ReactElement {
  if (props.runningHere) {
    return (
      <>
        <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
        <span>{props.copy.stopButton}</span>
      </>
    );
  }
  return (
    <>
      <Play className="h-4 w-4 fill-current" aria-hidden="true" />
      <span>{props.copy.startButton}</span>
    </>
  );
}

export function PopupApp(): ReactElement {
  const session = usePopupSession();
  const copy = getMessages(session.settings.locale).popup;

  const openSidePanel = (): void => {
    if (session.activeWindowId === null) return;
    void chrome.sidePanel.open({ windowId: session.activeWindowId });
  };

  const toggleLocale = (): void => {
    const nextLocale: AppLocale = session.settings.locale === 'vi' ? 'en' : 'vi';
    void session.updateSettings({ locale: nextLocale });
  };

  return (
    <main className="flex w-[340px] flex-col gap-3 bg-surface-page p-4 text-ink-primary">
      <PopupHeader
        status={session.displayStatus}
        locale={session.settings.locale}
        onToggleLocale={toggleLocale}
      />
      <PopupSettingsCard
        settings={session.settings}
        copy={copy}
        lockLanguage={session.runningHere}
        onUpdate={(patch) => void session.updateSettings(patch)}
      />
      <PopupNotices
        copy={copy}
        displayStatus={session.displayStatus}
        errorMessage={session.errorMessage}
        localNotice={session.localNotice}
        translationState={session.translationState}
        preparingTranslation={session.preparingTranslation}
        detectedLang={session.detectedLang}
        onDownloadPack={() => void session.downloadTranslationPack()}
      />
      <div className="flex flex-col gap-2">
        <Button
          variant={session.runningHere ? 'danger' : 'primary'}
          fullWidth
          disabled={session.busy || session.activeTabId === null}
          onClick={() => void session.toggleSubtitles()}
        >
          <ActionButtonContent runningHere={session.runningHere} copy={copy} />
        </Button>
        <Button
          variant="secondary"
          fullWidth
          disabled={session.activeWindowId === null}
          onClick={openSidePanel}
        >
          <PanelRightOpen className="h-4 w-4" aria-hidden="true" />
          <span>{copy.openSidePanelButton}</span>
        </Button>
      </div>
    </main>
  );
}
