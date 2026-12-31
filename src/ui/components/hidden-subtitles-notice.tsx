import type { ReactElement } from 'react';
import { getMessages } from '../../domain/i18n';
import type { AppLocale } from '../../domain/tinyasr.types';
import { Button } from './button';
import { InlineAlert } from './inline-alert';

/** Cả phụ đề gốc và bản dịch đều tắt: nói rõ để người dùng không tưởng app bị hỏng. */
export function HiddenSubtitlesNotice(props: {
  readonly locale: AppLocale;
  readonly onShow: () => void;
}): ReactElement {
  const copy = getMessages(props.locale).session;
  return (
    <InlineAlert
      tone="warning"
      action={
        <Button variant="secondary" size="sm" onClick={props.onShow}>
          {copy.showAgain}
        </Button>
      }
    >
      {copy.hiddenNotice}
    </InlineAlert>
  );
}
