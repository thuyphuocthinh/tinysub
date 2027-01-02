export const THEME_STORAGE_KEY = 'tinysub_theme';

export type Theme = 'light' | 'dark';
/** `system`: đi theo cài đặt sáng tối của máy. */
export type ThemeChoice = Theme | 'system';

export function parseThemeChoice(saved: string | null): ThemeChoice {
  return saved === 'light' || saved === 'dark' ? saved : 'system';
}

export function resolveTheme(choice: ThemeChoice, system: Theme): Theme {
  return choice === 'system' ? system : choice;
}

/** Bấm về đúng màu của máy thì lại đi theo máy, nên không cần thêm lựa chọn "Theo máy". */
export function toggleThemeChoice(shown: Theme, system: Theme): ThemeChoice {
  const next: Theme = shown === 'dark' ? 'light' : 'dark';
  return next === system ? 'system' : next;
}
