import { Globe } from 'lucide-react';
import type { ReactElement } from 'react';
import { getMessages } from '../../domain/i18n';
import type { AppLocale } from '../../domain/tinyasr.types';
import { Button } from './button';

export interface LocaleToggleProps {
  readonly locale: AppLocale;
  readonly onToggle: () => void;
}

export function LocaleToggle({ locale, onToggle }: LocaleToggleProps): ReactElement {
  const label = getMessages(locale).localeToggleLabel;
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={onToggle}
      aria-label={label}
      title={label}
      className="h-7 gap-1 px-2 text-[11px] font-bold tracking-wide uppercase"
    >
      <Globe className="h-3.5 w-3.5" aria-hidden="true" />
      <span translate="no">{locale.toUpperCase()}</span>
    </Button>
  );
}
