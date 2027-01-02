import { Captions } from 'lucide-react';
import { useMemo, type ReactElement } from 'react';
import { getMessages, type AppMessages } from '../../domain/i18n';
import {
  getLanguagePack,
  LANGUAGE_PACKS,
  SIDE_PANEL_WORKSPACE_KEY,
  type AppLocale,
  type SidePanelWorkspace,
  type SubtitleBackdropStyle,
  type SubtitleSessionStatus,
  type TinyAsrInputLanguage,
  type TinyAsrLanguageCode,
  type TinySubSettings,
  type TranslationMode,
  type TranslationTargetLanguage,
} from '../../domain/tinyasr.types';
import { DisplayModeControl } from '../components/display-mode-control';
import { LocaleToggle } from '../components/locale-toggle';
import { InlineSegmentedSwitch, type SegmentedOption } from '../components/segmented-group';
import { Select, type SelectOption } from '../components/select';
import { StatusPill } from '../components/status-pill';
import { ThemeToggle } from '../components/theme-toggle';
import { PopupAppearanceAccordion } from './popup-appearance';
import { PopupFooterActions } from './popup-footer';
import { PopupNotices } from './popup-notices';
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
        <ThemeToggle locale={props.locale} />
        <LocaleToggle locale={props.locale} onToggle={props.onToggleLocale} />
        <StatusPill status={props.status} locale={props.locale} />
      </div>
    </header>
  );
}

interface PopupSettingsCardProps {
  readonly settings: TinySubSettings;
  readonly copy: AppMessages['popup'];
  readonly aiFallback: boolean;
  readonly aiSupported: boolean;
  readonly detectedLang: TinyAsrLanguageCode | null;
  readonly onUpdate: (patch: Partial<TinySubSettings>) => void;
}

function buildPopupOptions(copy: AppMessages['popup'], aiSupported: boolean) {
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
    {
      value: 'ai',
      label: copy.translationModeAiShort,
      title: copy.translationModeAi,
      disabled: !aiSupported,
    },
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

function renderDetectedBadge(
  lang: TinyAsrInputLanguage,
  detectedLang: TinyAsrLanguageCode | null,
): ReactElement | undefined {
  if (lang !== 'auto' || !detectedLang) return undefined;
  const pack = getLanguagePack(detectedLang);
  return (
    <span
      translate="no"
      title={pack.label}
      className="inline-flex items-center rounded-md border border-accent-border bg-accent-soft px-1.5 py-0.5 text-[10px] font-bold text-accent-ink"
    >
      {`→ ${pack.badge}`}
    </span>
  );
}

function renderTranslationModePill(
  bilingual: boolean,
  copy: AppMessages['popup'],
  options: readonly SegmentedOption<TranslationMode>[],
  value: TranslationMode,
  onChange: (mode: TranslationMode) => void,
): ReactElement | undefined {
  if (!bilingual) return undefined;
  return (
    <InlineSegmentedSwitch
      ariaLabel={copy.translationModeLabel}
      options={options}
      value={value}
      onChange={onChange}
    />
  );
}

function resolveModeHint(props: PopupSettingsCardProps): string {
  const { settings, aiFallback, aiSupported } = props;
  const copy = getMessages(settings.locale).session;
  if (!aiSupported) return copy.aiUnsupportedHint;
  if (settings.translationMode === 'fast') return copy.fastHint;
  return aiFallback ? copy.aiFallbackHint : copy.aiHint;
}

function PopupSettingsCard(props: PopupSettingsCardProps): ReactElement {
  const { settings, copy, aiSupported, detectedLang, onUpdate } = props;
  const opts = useMemo(() => buildPopupOptions(copy, aiSupported), [copy, aiSupported]);
  const bilingual = settings.translateTo !== 'off';
  const detectedBadge = renderDetectedBadge(settings.lang, detectedLang);
  const modePill = renderTranslationModePill(
    bilingual,
    copy,
    opts.translationModeOptions,
    aiSupported ? settings.translationMode : 'fast',
    (translationMode) => onUpdate({ translationMode }),
  );

  return (
    <section
      aria-label={copy.settingsAriaLabel}
      className="flex flex-col gap-3 rounded-2xl border border-border-subtle bg-surface-card p-3.5 shadow-xs"
    >
      <Select
        label={copy.videoLangLabel}
        labelAction={detectedBadge}
        options={opts.languageOptions}
        value={settings.lang}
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
      {bilingual && (
        <p aria-live="polite" className="-mt-1.5 mb-0 text-[11px] leading-4 text-ink-secondary">
          {resolveModeHint(props)}
        </p>
      )}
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

export function PopupApp(): ReactElement {
  const session = usePopupSession();
  const copy = getMessages(session.settings.locale).popup;

  const openSidePanel = (workspace: SidePanelWorkspace): void => {
    if (session.activeWindowId === null) return;
    void chrome.storage.session.set({ [SIDE_PANEL_WORKSPACE_KEY]: workspace });
    void chrome.sidePanel.open({ windowId: session.activeWindowId });
  };

  const toggleLocale = (): void => {
    const nextLocale: AppLocale = session.settings.locale === 'vi' ? 'en' : 'vi';
    void session.updateSettings({ locale: nextLocale });
  };

  return (
    <main className="flex w-[340px] flex-col gap-3 bg-surface-page p-4 text-ink-primary">
      <PopupHeader status={session.displayStatus} locale={session.settings.locale} onToggleLocale={toggleLocale} />
      <PopupSettingsCard
        settings={session.settings}
        copy={copy}
        aiFallback={session.aiFallback}
        aiSupported={session.aiSupported}
        detectedLang={session.runningHere ? session.detectedLang : null}
        onUpdate={(patch) => void session.updateSettings(patch)}
      />
      <PopupNotices session={session} />
      <PopupFooterActions session={session} onOpenWorkspace={openSidePanel} />
    </main>
  );
}
