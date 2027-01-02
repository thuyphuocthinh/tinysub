import { useState, type ReactElement } from 'react';
import { getMessages } from '../../domain/i18n';
import type { AppLocale, SessionTranscriptRecord } from '../../domain/tinyasr.types';
import { InlineSegmentedSwitch } from '../components/segmented-group';
import type { WordTools } from './cue-card';
import { SavedWordsView } from './saved-words-view';
import { SessionHistoryView } from './session-history';
import type { SavedWordsState } from './use-saved-words';
import type { TranscriptHistoryState } from './use-transcript-history';

type Section = 'sessions' | 'words';

/** Tab Phiên trước: các phiên đã xem và các từ đã lưu. */
export function ReviewWorkspace(props: {
  readonly locale: AppLocale;
  readonly history: TranscriptHistoryState;
  readonly saved: SavedWordsState;
  /** Chưa lưu từ nào và không tra từ được thì phần này không có gì để xem. */
  readonly canSaveWords: boolean;
  readonly onToggleBookmark: (cueId: string) => void;
  readonly toolsFor: (session: SessionTranscriptRecord) => WordTools | undefined;
}): ReactElement {
  const { locale, saved } = props;
  const copy = getMessages(locale).savedWords;
  const [section, setSection] = useState<Section>('sessions');
  const offerWords = props.canSaveWords || saved.words.length > 0 || saved.removed !== null;
  const switcher = (
    <InlineSegmentedSwitch<Section>
      ariaLabel={copy.switchLabel}
      stretch
      value={section}
      options={[
        { value: 'sessions', label: copy.sessionsSection },
        { value: 'words', label: copy.wordsSection(saved.words.length) },
      ]}
      onChange={setSection}
    />
  );
  if (offerWords && section === 'words') return <SavedWordsView locale={locale} saved={saved} switcher={switcher} />;
  return (
    <SessionHistoryView
      locale={locale}
      history={props.history}
      switcher={offerWords ? switcher : null}
      onToggleBookmark={props.onToggleBookmark}
      toolsFor={props.toolsFor}
    />
  );
}
