// Gemensamma byggstenar för gränssnittet: ikoner, ark, toast och diagram.

import { t } from './i18n.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const P = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="14" r="3.5"/>',
  log: '<path d="M5 4h14v16H5zM9 9h6M9 13h6M9 17h4"/>',
  more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>',
  drop: '<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"/>',
  chew: '<circle cx="12" cy="12" r="8"/><path d="M8 12h8"/>',
  tooth: '<path d="M7 3c-2.5 0-4 2-4 5 0 3 1.5 4.5 2 7 .6 3 1 6 2.5 6S9 16 12 16s3 5 4.5 5 1.9-3 2.5-6c.5-2.5 2-4 2-7 0-3-1.5-5-4-5-2 0-3 1-5 1S9 3 7 3z"/>',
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
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>',
};

export const icon = (name, size = 20, sw = 1.7) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;

// --- Toast ---
let toastTimer;
export function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

// --- Ark nerifrån. html kan innehålla knappar med data-act; de hanteras av appens vanliga klickhanterare. ---
export function openSheet(html, { label = t('Dialog'), onClose } = {}) {
  const root = document.getElementById('sheet-root');
  root.innerHTML = `<div class="sheet-wrap" data-sheet-bg><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(label)}"><div class="grab"></div>${html}</div></div>`;
  const wrap = root.firstElementChild;
  wrap.addEventListener('click', (e) => { if (e.target === wrap) closeSheet(); });
  sheetClose = onClose || null;
  const first = wrap.querySelector('input, textarea, select, button:not([data-act="close-sheet"])');
  setTimeout(() => first?.focus?.({ preventScroll: true }), 50);
  return wrap.querySelector('.sheet');
}
let sheetClose = null;
export function closeSheet() {
  document.getElementById('sheet-root').innerHTML = '';
  const f = sheetClose; sheetClose = null;
  f?.();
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

// Mjuk kurva för bärtiden. values i timmar (null = saknas), goal i timmar.
export function curve(values, { goal = 22, width = 326, height = 100, lo = 16, hi = 24, labels = [] } = {}) {
  const n = values.length;
  const pad = 8;
  const xs = values.map((_, i) => pad + (i * (width - 2 * pad)) / Math.max(1, n - 1));
  const y = (v) => height - ((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * (height - 14) - 4;
  const pts = values.map((v, i) => (v == null ? null : [xs[i], y(v)])).filter(Boolean);
  const gy = y(goal);
  let line = '';
  if (pts.length) {
    line = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      const mx = (x0 + x1) / 2;
      line += ` C${mx.toFixed(1)} ${y0.toFixed(1)} ${mx.toFixed(1)} ${y1.toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}`;
    }
  }
  const last = pts[pts.length - 1];
  const fill = pts.length > 1 ? `${line} L${last[0].toFixed(1)} ${height} L${pts[0][0].toFixed(1)} ${height} Z` : '';
  const desc = values.map((v, i) => `${labels[i] || ''} ${v == null ? t('saknas') : t`${v.toFixed(1)} timmar`}`).join(', ');
  return `<svg viewBox="0 0 ${width} ${height}" width="100%" height="${height}" preserveAspectRatio="none" role="img" aria-label="${t('Bärtid per dag')}: ${esc(desc)}" style="display:block;overflow:visible">
    <defs><linearGradient id="fyll" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--green)" stop-opacity=".28"/><stop offset="1" style="stop-color:var(--green)" stop-opacity="0"/></linearGradient></defs>
    ${fill ? `<path d="${fill}" fill="url(#fyll)"/>` : ''}
    <line x1="0" y1="${gy.toFixed(1)}" x2="${width}" y2="${gy.toFixed(1)}" style="stroke:var(--muted)" stroke-opacity=".6" stroke-width="1" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/>
    ${line ? `<path d="${line}" fill="none" style="stroke:var(--green)" stroke-width="2" vector-effect="non-scaling-stroke"/>` : ''}
    ${last ? `<line x1="${last[0].toFixed(1)}" y1="0" x2="${last[0].toFixed(1)}" y2="${height}" style="stroke:var(--muted)" stroke-opacity=".6" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>` : ''}
  </svg>`;
}

// Den sista punkten ritas som HTML så att den förblir rund när diagrammet sträcks.
export function curveDot(values, { width = 326, height = 100, lo = 16, hi = 24 } = {}) {
  const n = values.length;
  let i = n - 1;
  while (i >= 0 && values[i] == null) i--;
  if (i < 0) return '';
  const pad = 8;
  const x = (pad + (i * (width - 2 * pad)) / Math.max(1, n - 1)) / width * 100;
  const v = values[i];
  const yy = height - ((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * (height - 14) - 4;
  return `<span aria-hidden="true" style="position:absolute;left:calc(${x}% - 6px);top:${yy - 6}px;width:12px;height:12px;border-radius:50%;background:var(--card);border:2px solid var(--green);box-sizing:border-box"></span>`;
}
