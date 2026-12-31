import { Captions, Download, PanelRightOpen, Play, Square } from 'lucide-react';
import { useMemo, type ReactElement } from 'react';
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
  type TranslationState,
  type TranslationTargetLanguage,
} from '../../domain/tinyasr.types';
import { Button } from '../components/button';
import { InlineAlert } from '../components/inline-alert';
import { LocaleToggle } from '../components/locale-toggle';
import { SegmentedGroup, type SegmentedOption } from '../components/segmented-group';
import { Select, type SelectOption } from '../components/select';
import { StatusPill } from '../components/status-pill';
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
  return { languageOptions, translateOptions, fontSizeOptions, backdropOptions };
}

function PopupSettingsCard({
  settings,
  copy,
  lockLanguage,
  onUpdate,
}: PopupSettingsCardProps): ReactElement {
  const opts = useMemo(() => buildPopupOptions(copy), [copy]);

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
        options={opts.translateOptions}
        value={settings.translateTo}
        searchPlaceholder={copy.searchTargetPlaceholder}
        emptyLabel={copy.noLangMatch}
        onChange={(translateTo) => onUpdate({ translateTo })}
      />
      <SegmentedGroup
        label={copy.fontSizeLabel}
        valueLabel={`${settings.fontSizePx}px`}
        options={opts.fontSizeOptions}
        value={settings.fontSizePx}
        onChange={(fontSizePx) => onUpdate({ fontSizePx })}
      />
      <SegmentedGroup
        label={copy.backdropLabel}
        options={opts.backdropOptions}
        value={settings.backdrop}
        onChange={(backdrop) => onUpdate({ backdrop })}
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
