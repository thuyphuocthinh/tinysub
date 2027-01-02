import { Moon, Sun } from 'lucide-react';
import type { ReactElement } from 'react';
import { getMessages } from '../../domain/i18n';
import type { AppLocale } from '../../domain/tinyasr.types';
import { useTheme } from '../lib/theme';
import { Button } from './button';

export function ThemeToggle({ locale }: { readonly locale: AppLocale }): ReactElement {
  const { theme, toggle } = useTheme();
  const copy = getMessages(locale);
  const label = theme === 'dark' ? copy.useLightTheme : copy.useDarkTheme;
  const Icon = theme === 'dark' ? Sun : Moon;
  return (
    <Button variant="ghost" size="none" onClick={toggle} aria-label={label} title={label} className="h-7 w-7 shrink-0">
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
    </Button>
  );
}
