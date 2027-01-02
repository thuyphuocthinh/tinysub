import { Play, RotateCcw } from 'lucide-react';
import { useMemo, type ReactElement } from 'react';
import { getMessages, type AppMessages } from '../../../domain/i18n';
import {
  LANGUAGE_PACKS,
  type AppLocale,
  type TinyAsrInputLanguage,
  type TranslationMode,
  type TranslationTargetLanguage,
} from '../../../domain/tinyasr.types';
import { Button } from '../../components/button';
import { InlineSegmentedSwitch, type SegmentedOption } from '../../components/segmented-group';
import { Select, type SelectOption } from '../../components/select';
import type { FileStudio } from './use-file-studio';

interface StudioSelectOptions {
  readonly langs: readonly SelectOption<TinyAsrInputLanguage>[];
  readonly targets: readonly SelectOption<TranslationTargetLanguage>[];
  readonly modes: readonly SegmentedOption<TranslationMode>[];
}

function buildSelectOptions(copy: AppMessages['popup']): StudioSelectOptions {
  const packs = LANGUAGE_PACKS.map(({ code, label, badge }) => ({ value: code, label, badge }));
  return {
    langs: [{ value: 'auto', label: copy.autoLangLabel, badge: 'AUTO' }, ...packs],
    targets: [{ value: 'off', label: copy.translateOffLabel, badge: 'OFF' }, ...packs],
    modes: [
      { value: 'fast', label: copy.translationModeFastShort, title: copy.translationModeFast },
      { value: 'ai', label: copy.translationModeAiShort, title: copy.translationModeAi },
    ],
  };
}

/** Trước khi làm thì để chọn; làm xong thì đổi bản dịch ngay, còn đổi tiếng nói thì phải nhận diện lại. */
export function StudioOptionsCard(props: {
  readonly locale: AppLocale;
  readonly studio: FileStudio;
}): ReactElement {
  const { studio } = props;
  const { popup: copy, studio: studioCopy } = getMessages(props.locale);
  const { langs, targets, modes } = useMemo(() => buildSelectOptions(copy), [copy]);
  const { lang, translateTo, translationMode } = studio.options;
  const isReady = studio.job.phase === 'ready';
  const modeSwitch = translateTo !== 'off' && (
    <InlineSegmentedSwitch
      ariaLabel={copy.translationModeLabel}
      options={modes}
      value={translationMode}
      onChange={(next) => studio.changeTranslation({ translationMode: next })}
    />
  );
  const Icon = isReady ? RotateCcw : Play;

  return (
    <div className="flex shrink-0 flex-col gap-2.5 rounded-xl border border-border-subtle bg-surface-card p-3">
      <Select label={copy.translateLabel} labelAction={modeSwitch} options={targets} value={translateTo} searchPlaceholder={copy.searchTargetPlaceholder} emptyLabel={copy.noLangMatch} onChange={(next) => studio.changeTranslation({ translateTo: next })} />
      <Select label={copy.videoLangLabel} options={langs} value={lang} searchPlaceholder={copy.searchLangPlaceholder} emptyLabel={copy.noLangMatch} onChange={studio.setLang} />
      <Button variant={isReady ? 'secondary' : 'primary'} size={isReady ? 'sm' : 'md'} fullWidth disabled={!studio.mediaUrl} onClick={studio.transcribe}>
        <Icon className={isReady ? 'h-3.5 w-3.5' : 'h-4 w-4 fill-current'} aria-hidden="true" />
        <span>{isReady ? studioCopy.redoButton : studioCopy.startButton}</span>
      </Button>
    </div>
  );
}
