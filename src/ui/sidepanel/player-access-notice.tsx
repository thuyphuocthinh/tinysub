import type { ReactElement } from 'react';
import { getMessages } from '../../domain/i18n';
import type { AppLocale } from '../../domain/tinyasr.types';
import { Button } from '../components/button';
import { InlineAlert } from '../components/inline-alert';
import type { PlayerAccess } from './use-player-access';

export function PlayerAccessNotice(props: {
  readonly locale: AppLocale;
  readonly access: PlayerAccess;
}): ReactElement | null {
  const { origin, allow, later } = props.access;
  if (!origin) return null;
  const copy = getMessages(props.locale).session;
  return (
    <div className="px-3.5 pt-2.5">
      <InlineAlert tone="info">
        <span className="block">{copy.playerAccess(new URL(origin).hostname)}</span>
        <span className="mt-2 flex gap-2">
          <Button variant="primary" size="sm" onClick={allow}>{copy.playerAllow}</Button>
          <Button variant="ghost" size="sm" onClick={later}>{copy.playerLater}</Button>
        </span>
      </InlineAlert>
    </div>
  );
}
