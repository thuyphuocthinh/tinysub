import { useEffect, useState, type ReactElement } from 'react';
import { getMessages } from '../../domain/i18n';
import type { AppLocale } from '../../domain/tinyasr.types';
import { InlineAlert } from './inline-alert';

const HINT_DELAY_MS = 10_000;

/** Chế độ tự nhận diện chưa nghe thấy lời nói: chờ lâu thì gợi ý cách xử lý. */
export function WaitingSpeechNotice({ locale }: { readonly locale: AppLocale }): ReactElement {
  const copy = getMessages(locale).session;
  const [showHint, setShowHint] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setShowHint(true), HINT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <InlineAlert tone="info">
      {copy.waitingTitle}
      {showHint && ` ${copy.waitingHint}`}
    </InlineAlert>
  );
}
