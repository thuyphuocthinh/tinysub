import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseThemeChoice, resolveTheme, THEME_STORAGE_KEY, toggleThemeChoice } from '../theme';

describe('domain/theme', () => {
  it('follows the device until the user picks something else', () => {
    expect(parseThemeChoice(null)).toBe('system');
    expect(parseThemeChoice('purple')).toBe('system');
    expect(resolveTheme('system', 'dark')).toBe('dark');
    expect(resolveTheme('light', 'dark')).toBe('light');
  });

  it('goes back to following the device when toggled to the device colour', () => {
    expect(toggleThemeChoice('light', 'light')).toBe('dark');
    expect(toggleThemeChoice('dark', 'light')).toBe('system');
    expect(toggleThemeChoice('dark', 'dark')).toBe('light');
    expect(toggleThemeChoice('light', 'dark')).toBe('system');
  });

  it('shares its storage key with the script that runs before the first paint', () => {
    const script = readFileSync(new URL('../../../public/theme.js', import.meta.url), 'utf8');
    expect(script).toContain(`'${THEME_STORAGE_KEY}'`);
  });
});
