import { useSyncExternalStore } from 'react';
import {
  parseThemeChoice,
  resolveTheme,
  THEME_STORAGE_KEY,
  toggleThemeChoice,
  type Theme,
} from '../../domain/theme';

// localStorage đọc được ngay, còn chrome.storage phải chờ nên trang sẽ chớp sai màu lúc mở.
const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set<() => void>();

function readSystem(): Theme {
  return systemDark.matches ? 'dark' : 'light';
}

function readTheme(): Theme {
  return resolveTheme(parseThemeChoice(localStorage.getItem(THEME_STORAGE_KEY)), readSystem());
}

function refresh(): void {
  document.documentElement.dataset.theme = readTheme();
  listeners.forEach((listener) => listener());
}

systemDark.addEventListener('change', refresh);
// Popup và Side Panel cùng mở thì đổi ở một bên, bên kia đổi theo.
window.addEventListener('storage', refresh);

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function toggle(): void {
  localStorage.setItem(THEME_STORAGE_KEY, toggleThemeChoice(readTheme(), readSystem()));
  refresh();
}

export function useTheme(): { readonly theme: Theme; readonly toggle: () => void } {
  return { theme: useSyncExternalStore(subscribe, readTheme), toggle };
}
