// Tema, mörkt eller ljust läge och språk. Färgerna finns i app.css under [data-theme] och [data-mode].

import { setLang, resolveLang } from './i18n.js';
import { plugin } from './native.js';

// preview: [bakgrund, fyllnadsfärg] i mörkt och ljust läge, för rutorna i inställningarna.
export const THEMES = [
  { id: 'green', label: 'Mint', dark: ['#081316', '#77f0c7'], light: ['#f4f8f6', '#70e4bd'] },
  { id: 'blue', label: 'Midnight', dark: ['#050a13', '#91d7ff'], light: ['#F3F6FB', '#2F7DF6'] },
  { id: 'beige', label: 'Pearl', dark: ['#181512', '#f2d5a5'], light: ['#fcf9f3', '#e9c995'] },
  { id: 'lavender', label: 'Lavender', dark: ['#151124','#ccb5ff'], light: ['#f8f6ff','#c4acf9'] },
  { id: 'red', label: 'Rose', dark: ['#1b1015', '#ff9e97'], light: ['#fff6f5', '#e76569'] },
  { id: 'aurora', label: 'Aurora', dark: ['#080f20','#63f2dd'], light: ['#f4f8ff','#62e1dd'] },
];
export const preview = (theme) => theme[document.documentElement.dataset.mode === 'light' ? 'light' : 'dark'];

const media = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: light)') : null;
let nativeBackground;

export function resolveMode(mode) {
  if (mode === 'dark' || mode === 'light') return mode;
  return media?.matches ? 'light' : 'dark';
}

export function applyLook(settings) {
  const theme = THEMES.some((x) => x.id === settings.theme) ? settings.theme : 'green';
  const mode = resolveMode(settings.mode);
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.dataset.mode = mode;
  setLang(resolveLang(settings.lang));
  syncBackground();
  try { plugin('StatusBar')?.setStyle?.({ style: mode === 'light' ? 'LIGHT' : 'DARK' }); } catch { /* finns inte i webbläsaren */ }
}

export function syncBackground() {
  // Safari och iOS-vyn bakom webbsidan följer samma färg som sidans ytterkant.
  requestAnimationFrame(() => {
    const color = getComputedStyle(document.documentElement).getPropertyValue('--page-background').trim();
    const meta = document.querySelector('meta[name="theme-color"]');
    if (!color) return;
    if (meta && meta.content !== color) meta.content = color;
    const app = plugin('AppBackground');
    if (!app?.setColor || nativeBackground === color) return;
    nativeBackground = color;
    app.setColor({ color }).catch(() => {
      if (nativeBackground === color) nativeBackground = undefined;
    });
  });
}

export function onSystemModeChange(fn) {
  media?.addEventListener?.('change', fn);
}
