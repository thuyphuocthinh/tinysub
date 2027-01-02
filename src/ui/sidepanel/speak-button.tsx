import { Volume2 } from 'lucide-react';
import { useSyncExternalStore, type ReactElement } from 'react';
import { getMessages } from '../../domain/i18n';
import type { AppLocale } from '../../domain/tinyasr.types';
import { findVoiceId, speakWord, watchVoices } from '../../engine/word-speaker';
import { Button } from '../components/button';

/** Máy không có giọng tiếng Anh thì không hiện nút loa. */
export function useCanSpeak(): boolean {
  return useSyncExternalStore(watchVoices, findVoiceId) !== null;
}

export function SpeakButton({ word, locale }: { readonly word: string; readonly locale: AppLocale }): ReactElement {
  const label = getMessages(locale).words.speak(word);
  return (
    <Button variant="ghost" size="icon" aria-label={label} title={label} onClick={() => speakWord(word)}>
      <Volume2 className="h-4 w-4" aria-hidden="true" />
    </Button>
  );
}
