import { Volume2 } from 'lucide-react';
import { useSyncExternalStore, type ReactElement } from 'react';
import { getMessages } from '../../domain/i18n';
import type { AppLocale } from '../../domain/tinyasr.types';
import type { LookupLanguage } from '../../domain/word-lookup';
import { getVoiceState, speakWord, watchVoices, type VoiceState } from '../../engine/word-speaker';
import { Button } from '../components/button';

/** Chỉ hiện nút loa khi máy có giọng của tiếng đó. */
export function useVoiceState(lang: LookupLanguage): VoiceState {
  return useSyncExternalStore(watchVoices, () => getVoiceState(lang));
}

export function SpeakButton(props: {
  readonly word: string;
  /** Chữ đưa cho giọng đọc; khác với từ khi từ có chữ Hán. */
  readonly spoken: string;
  readonly lang: LookupLanguage;
  readonly locale: AppLocale;
}): ReactElement {
  const label = getMessages(props.locale).words.speak(props.word);
  return (
    <Button variant="ghost" size="icon" aria-label={label} title={label} onClick={() => speakWord(props.spoken, props.lang)}>
      <Volume2 className="h-4 w-4" aria-hidden="true" />
    </Button>
  );
}
