import { storage } from './storage.js';

export const APP_THEMES = [
  { id: 'system', label: 'System', mode: 'auto', skin: 'sky', note: 'Follows this device' },
  { id: 'sky', label: 'Classic sky', mode: 'light', skin: 'sky', note: 'The classic SkyPrep look' },
  { id: 'skyblue', label: 'Sky blue', mode: 'light', skin: 'skyblue', note: 'Extra blue across the app and chats', live: true },
  { id: 'love', label: 'Love', mode: 'light', skin: 'love', note: 'Rose, blush, and warm light', live: true },
  { id: 'gray', label: 'Soft gray', mode: 'light', skin: 'gray', note: 'Quiet silver and graphite', live: true },
  { id: 'black', label: 'Black', mode: 'dark', skin: 'black', note: 'Deep black with soft gray light', live: true },
];

const STORAGE_KEY = 'skychat.appTheme';

export function readAppTheme() {
  try {
    const saved = storage.getItem(STORAGE_KEY);
    return APP_THEMES.some((theme) => theme.id === saved) ? saved : 'system';
  } catch {
    return 'system';
  }
}

export function saveAppTheme(id) {
  try {
    storage.setItem(STORAGE_KEY, id);
  } catch {
    // A blocked storage area should not stop the theme from applying.
  }
}

export function applyAppTheme(id = readAppTheme()) {
  const theme = APP_THEMES.find((item) => item.id === id) || APP_THEMES[0];
  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const mode = theme.mode === 'auto' ? (prefersDark ? 'dark' : 'light') : theme.mode;
  document.documentElement.dataset.theme = mode;
  document.documentElement.dataset.skin = theme.skin;
  document.documentElement.dataset.appTheme = theme.id;
  document.documentElement.style.colorScheme = mode;
  return theme;
}
