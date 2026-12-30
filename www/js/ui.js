// Gemensamma byggstenar för gränssnittet: ikoner, ark, toast och diagram.

import { t } from './i18n.js';
import { syncBackground } from './appearance.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const P = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="14" r="3.5"/>',
  log: '<path d="M5 4h14v16H5zM9 9h6M9 13h6M9 17h4"/>',
  pencil: '<path d="M4 16 16.5 3.5a2.8 2.8 0 0 1 4 4L8 20l-5 1zM14 6l4 4"/>',
  settings: '<path d="M10 2h4l.6 2.5 2 .9 2.2-1.3 2.7 3-1.4 2.1.7 2.1 2.2.9-.5 3.8-2.5.3-1.3 1.8.5 2.3-3.6 1.8-1.6-2h-4l-1.6 2-3.6-1.8.5-2.3L4 16.3 1.5 16 1 12.2l2.2-.9.7-2.1-1.4-2.1 2.7-3 2.2 1.3 2-.9Z"/><circle cx="12" cy="12" r="3.5"/>',
  more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>',
  drop: '<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"/>',
  chew: '<circle cx="12" cy="12" r="8"/><path d="M8 12h8"/>',
  dentist: '<path d="M7.5 18.5c-2 .5-4.2 0-5.5-1.5 2-1 2-3.5 2-8a7 7 0 0 1 14 0c0 4.5 0 7 2 8-1.3 1.5-3.5 2-5.5 1.5"/><path d="M6.5 9c2.5-.5 4.5-2 5.5-4 1 2 2.2 3.2 3.5 4v2c0 3-1.8 5-4.5 5s-4.5-2-4.5-5Z"/><path d="M9 10.5h.01M13 10.5h.01M9.5 13q1.5 1 3 0" stroke-width="1.3"/><path d="M8.5 15.5v3L5 20a5 5 0 0 0-3 4.6V29h16M13.5 15.5v3l3.5 1.5M7 19.2c0 4 8 4 8 0M11 22.2V29"/><circle cx="13.5" cy="24" r=".65" fill="currentColor" stroke="none"/><circle cx="13.5" cy="27" r=".65" fill="currentColor" stroke="none"/><path d="M24 18c-2-1-4 .2-4 2.6 0 1.7.9 2.6 1.2 4.3.4 2 .6 4.1 1.6 4.1s1-3.5 2.7-3.5S27.2 29 28.2 29s1.2-2.1 1.6-4.1c.3-1.7 1.2-2.6 1.2-4.3 0-2.4-2-3.6-4-2.6-1 .5-2 .5-3 0Z"/><path d="M23 20.7q1.5.7 3 0" stroke-width="1.2"/>',
  tooth: '<path d="M7 3c-2.5 0-4 2-4 5 0 3 1.5 4.5 2 7 .6 3 1 6 2.5 6S9 16 12 16s3 5 4.5 5 1.9-3 2.5-6c.5-2.5 2-4 2-7 0-3-1.5-5-4-5-2 0-3 1-5 1S9 3 7 3z"/>',
  aligner: '<path d="M2 6.5a2.6 2.6 0 0 1 5.2 0L7 10c-.2 3.4 1.8 5.5 5 5.5s5.2-2.1 5-5.5l-.2-3.5a2.6 2.6 0 0 1 5.2 0l.2 3.6C22.6 16.3 18.3 21 12 21S1.4 16.3 1.8 10.1Z" fill="currentColor" fill-opacity=".12"/><path d="M2 10h4.8m10.4 0H22M4.6 16.9l3.5-2.6m7.8 0 3.5 2.6M12 16v4.7" stroke-width="1.15" opacity=".8"/>',
  swap: '<path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  chevron: '<path d="M9 6l6 6-6 6"/>',
  back: '<path d="M15 6l-6 6 6 6"/>',
  flip: '<path d="M4 7h11a5 5 0 0 1 0 10H8"/><path d="M7 4L4 7l3 3"/>',
  ghost: '<path d="M6 20V10a6 6 0 0 1 12 0v10l-2-2-2 2-2-2-2 2-2-2z"/><circle cx="10" cy="11" r="1"/><circle cx="14" cy="11" r="1"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
  pause: '<path d="M7 4h4v16H7zM13 4h4v16h-4z"/>',
  compare: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/>',
  heart: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>',
  moon: '<path d="M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10z"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  film: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5v14M17 5v14M3 9h4M3 15h4M17 9h4M17 15h4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5v.25"/>',
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>',
};

export const icon = (name, size = 20, sw = 1.7) =>
  `<svg width="${size}" height="${size}" viewBox="${name === 'dentist' ? '0 0 34 32' : '0 0 24 24'}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;

// --- Toast ---
let toastTimer;
export function toast(msg, undo) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  if (undo) {
    const button = document.createElement('button');
    button.textContent = document.documentElement.lang === 'sv' ? 'Ångra' : 'Undo';
    button.onclick = () => { el.classList.remove('show'); undo(); };
    el.append(button);
  }
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.classList.remove('show'); el.replaceChildren(); }, undo ? 6000 : 2600);
}

// --- Ark nerifrån. html kan innehålla knappar med data-act; de hanteras av appens vanliga klickhanterare. ---
export function openSheet(html, { label = t('Dialog'), onClose } = {}) {
  const root = document.getElementById('sheet-root');
  if (!root.firstElementChild) sheetTrigger = document.activeElement;
  setBackgroundInert(true);
  root.innerHTML = `<div class="sheet-wrap" data-sheet-bg><div class="sheet" role="dialog" aria-modal="true" tabindex="-1" aria-label="${esc(label)}"><div class="grab"></div>${html}</div></div>`;
  const wrap = root.firstElementChild;
  wrap.addEventListener('click', (e) => { if (e.target === wrap) closeSheet(); });
  sheetClose = onClose || null;
  // Arket får fokus, inte första fältet: på iPhone skulle tangentbordet annars dyka upp direkt.
  const sheet = wrap.querySelector('.sheet');
  syncBackground();
  sheet.focus({ preventScroll: true });
  sheet.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    const items = [...sheet.querySelectorAll('button, input, select, textarea, a[href], [tabindex="0"]')]
      .filter(el => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length);
    if (!items.length) { event.preventDefault(); return; }
    const first = items[0], last = items.at(-1), active = document.activeElement;
    if (event.shiftKey ? active === first || active === sheet : active === last) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  });
  dragToClose(sheet);
  return sheet;
}
let sheetClose = null;
let sheetTrigger = null;

function setBackgroundInert(hidden) {
  for (const id of ['view', 'tabs', 'overlay-root']) {
    const element = document.getElementById(id);
    element.inert = hidden;
    element.toggleAttribute('data-sheet-inert', hidden);
    if (hidden) element.setAttribute('aria-hidden', 'true');
    else element.removeAttribute('aria-hidden');
  }
}

// Dra arket nedåt för att stänga det, som på iPhone. Bara när arket är skrollat högst upp.
function dragToClose(sheet) {
  let y0 = null, dy = 0;
  sheet.addEventListener('touchstart', (e) => {
    if (sheet.scrollTop > 0 || e.target.closest('input, textarea, select, .pause-wheel, .journey-image')) { y0 = null; return; }
    y0 = e.touches[0].clientY; dy = 0; sheet.style.transition = 'none';
  }, { passive: true });
  sheet.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    dy = Math.max(0, e.touches[0].clientY - y0);
    if (dy > 0) sheet.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  sheet.addEventListener('touchend', () => {
    if (y0 == null) return;
    y0 = null;
    sheet.style.transition = 'transform .2s';
    if (dy > 110) { sheet.style.transform = 'translateY(100%)'; setTimeout(() => { if (sheet.isConnected) closeSheet(); }, 180); }
    else sheet.style.transform = '';
  });
}
export function closeSheet() {
  document.getElementById('sheet-root').innerHTML = '';
  const f = sheetClose; sheetClose = null;
  const trigger = sheetTrigger; sheetTrigger = null;
  setBackgroundInert(false);
  if (trigger?.isConnected) trigger.focus({ preventScroll: true });
  else document.getElementById('view').focus({ preventScroll: true });
  f?.();
  syncBackground();
}
export const sheetOpen = () => !!document.querySelector('#sheet-root .sheet');

export function confirmSheet({ title, text, ok = t('Ja'), cancel = t('Avbryt'), danger = false }) {
  return new Promise((resolve) => {
    let answered = false;
    const s = openSheet(`
      <h2 class="h2">${esc(title)}</h2>
      ${text ? `<p class="soft">${esc(text)}</p>` : ''}
      <button class="btn block ${danger ? 'danger' : ''}" data-ok>${esc(ok)}</button>
      <button class="btn ghost block" data-cancel>${esc(cancel)}</button>`, { label: title, onClose: () => { if (!answered) resolve(false); } });
    s.querySelector('[data-ok]').onclick = () => { answered = true; closeSheet(); resolve(true); };
    s.querySelector('[data-cancel]').onclick = () => { answered = true; closeSheet(); resolve(false); };
  });
}

// --- Diagram ---
export function ring(pct, { size = 120, stroke = 12, label = '', sub = '' } = {}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, pct));
  return `<div style="position:relative;width:${size}px;height:${size}px;flex-shrink:0">
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" style="stroke:var(--teal)" stroke-width="${stroke}"/>
      ${p > 0 ? `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" style="stroke:var(--green)" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${(c * p).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>` : ''}
    </svg>
    <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center">
      <span class="num" style="font-size:${Math.round(size / 4.6)}px;font-weight:500;line-height:1">${label}</span>
      ${sub ? `<span class="label" style="margin-top:4px;font-size:11px">${sub}</span>` : ''}
    </div></div>`;
}
