// Startpunkt: menyn, ritning av skärmar och gemensam hantering av klick och fält.

import { ctx, set, go, actions, register } from './core.js';
import { icon, closeSheet, sheetOpen } from './ui.js';
import { reschedule, onTap } from './notify.js';
import { plugin } from './native.js';
import * as setupScreen from './screens/setup.js';
import * as today from './screens/today.js';
import * as planScreen from './screens/plan.js';
import * as photosScreen from './screens/photosView.js';
import * as logScreen from './screens/log.js';
import * as more from './screens/more.js';

const TABS = [
  { id: 'idag', label: 'Idag', icon: 'home', screen: today },
  { id: 'schema', label: 'Schema', icon: 'calendar', screen: planScreen },
  { id: 'foton', label: 'Foton', icon: 'camera', screen: photosScreen },
  { id: 'logg', label: 'Logg', icon: 'log', screen: logScreen },
  { id: 'mer', label: 'Mer', icon: 'more', screen: more },
];

const view = document.getElementById('view');
const tabs = document.getElementById('tabs');
let lastTab = null;

function render({ scrollTop = false } = {}) {
  const setup = !ctx.state.setupDone;
  document.body.classList.toggle('no-tabs', setup || !!document.querySelector('#overlay-root .overlay'));
  const tab = TABS.find((t) => t.id === ctx.tab) || TABS[0];
  const screen = setup ? setupScreen : tab.screen;
  const first = lastTab !== (setup ? 'setup' : tab.id);
  lastTab = setup ? 'setup' : tab.id;

  // Behåll fokus och markör i ett fält om skärmen ritas om medan man skriver.
  const active = document.activeElement;
  const keepId = active && view.contains(active) && active.id ? active.id : null;
  const y = window.scrollY;

  view.innerHTML = screen.render();
  if (scrollTop || first) window.scrollTo(0, 0); else window.scrollTo(0, y);
  if (keepId) document.getElementById(keepId)?.focus({ preventScroll: true });

  tabs.innerHTML = setup ? '' : TABS.map((t) => `<button data-act="tab" data-tab="${t.id}" ${t.id === tab.id ? 'aria-current="page"' : ''} aria-label="${t.label}">${icon(t.icon, 22)}<span>${t.label}</span></button>`).join('');
  screen.mounted?.({ first });
}
ctx.render = render;

register({
  tab: ({ tab }) => go(tab),
  'close-sheet': () => closeSheet(),
});

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = actions[el.dataset.act];
  if (fn) { e.preventDefault(); fn({ ...el.dataset }, el, e); }
});

document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.dataset.bind) setupScreen.bind(el);
  if (el.dataset.note != null) logScreen.onNoteInput(el);
});

document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset.bind) { setupScreen.bind(el); render(); }
  if (el.dataset.remind || el.dataset.setting || el.dataset.clean != null || el.dataset.retainer != null) more.onSettingChange(el);
  if (el.dataset.restore != null) more.onRestore(el);
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && sheetOpen()) closeSheet();
});

// Idag-skärmen visar tider som rör sig: rita om varje halvminut, och när appen kommer tillbaka.
setInterval(() => {
  if (ctx.tab === 'idag' && ctx.state.setupDone && !sheetOpen() && !document.hidden && !document.querySelector('#overlay-root .overlay')) render();
}, 30000);

function resume() {
  if (!ctx.state.setupDone) return;
  if (!sheetOpen() && !document.querySelector('#overlay-root .overlay')) render();
  reschedule(ctx.state);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) resume(); });
plugin('App')?.addListener('appStateChange', ({ isActive }) => { if (isActive) resume(); });

onTap((tab) => go(tab));

render();
if (ctx.state.setupDone) reschedule(ctx.state);

// Ta bort Capacitors startskärm när första skärmen är ritad.
plugin('SplashScreen')?.hide?.();
