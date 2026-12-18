// Tema, mörkt eller ljust läge och språk. Färgerna finns i app.css under [data-theme] och [data-mode].

import { setLang, resolveLang } from './i18n.js';
import { plugin } from './native.js';

// preview: [bakgrund, fyllnadsfärg] i mörkt och ljust läge, för rutorna i inställningarna.
export const THEMES = [
  { id: 'green', label: 'Grön', dark: ['#030709', '#00FF7B'], light: ['#F3F7F5', '#00E06C'] },
  { id: 'blue', label: 'Blå', dark: ['#04070D', '#4DA3FF'], light: ['#F3F6FB', '#2F7DF6'] },
  { id: 'beige', label: 'Beige', dark: ['#12100D', '#E0B984'], light: ['#F5EFE6', '#B98A52'] },
  { id: 'red', label: 'Röd', dark: ['#0D0607', '#FF4D5E'], light: ['#FBF3F3', '#E23B4E'] },
];
export const preview = (theme) => theme[document.documentElement.dataset.mode === 'light' ? 'light' : 'dark'];

const media = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: light)') : null;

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
  // Statusraden och Safaris färg följer bakgrunden.
  requestAnimationFrame(() => {
    const bg = getComputedStyle(document.body).getPropertyValue('--bg').trim();
    let meta = document.querySelector('meta[name="theme-color"]');
    if (meta && bg) meta.setAttribute('content', bg);
  });
  try { plugin('StatusBar')?.setStyle?.({ style: mode === 'light' ? 'LIGHT' : 'DARK' }); } catch { /* finns inte i webbläsaren */ }
}

export function onSystemModeChange(fn) {
  media?.addEventListener?.('change', fn);
}
