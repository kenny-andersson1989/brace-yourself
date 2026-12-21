import { weekly, checkZone } from './studio.js';
// Startpunkt: menyn, ritning av skärmar och gemensam hantering av klick och fält.

import { ctx, set, go, actions, register, syncAll } from './core.js';
import { takeEvents, applyEvents, onEvents } from './device.js';
import { t, getLang } from './i18n.js';
import { applyLook, onSystemModeChange } from './appearance.js';
import { icon, closeSheet, sheetOpen } from './ui.js';
import { onTap } from './notify.js';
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
  const h=new Date().getHours();
  document.documentElement.dataset.daypart=h<6||h>=21?'night':h<11?'morning':h>=17?'evening':'day';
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

  view.dataset.page = setup ? 'setup' : tab.id;
  view.innerHTML = screen.render();
  if (first && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    view.animate([{ opacity: .4, transform: 'translateY(7px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' });
  }
  if (scrollTop || first) window.scrollTo(0, 0); else window.scrollTo(0, y);
  if (keepId) document.getElementById(keepId)?.focus({ preventScroll: true });

  tabs.setAttribute('aria-label', t('Huvudmeny'));
  tabs.innerHTML = setup ? '' : TABS.map((x) => {
    const label = x.id === 'logg' ? (getLang()==='sv'?'Insikter':'Insights') : t(x.label);
    return `<button data-act="tab" data-tab="${x.id}" ${x.id === tab.id ? 'aria-current="page"' : ''} aria-label="${label}">${icon(x.icon, 20)}<span>${label}</span></button>`;
  }).join('');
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
  if (el.dataset.remind || el.dataset.setting || el.dataset.clean != null || el.dataset.retainer != null || el.dataset.calendar != null) {
    more.onSettingChange(el);
    today.refreshCleanSheet();
  }
  if (el.dataset.restore != null) more.onRestore(el);
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && sheetOpen()) closeSheet();
});

setInterval(()=>{if(ctx.tab==='idag'&&!document.hidden)today.tick();},1000);

// Idag-skärmen visar tider som rör sig: rita om varje halvminut, och när appen kommer tillbaka.
setInterval(() => {
  if (ctx.tab === 'idag' && ctx.state.setupDone && !sheetOpen() && !document.hidden && !document.querySelector('#overlay-root .overlay')) render();
}, 30000);

// Hämtar det som gjorts i widgeten, med Siri eller snabbvalen medan appen var stängd.
async function drain() {
  const events = await takeEvents();
  if (!events.length) return false;
  const { state, tab } = applyEvents(ctx.state, events);
  if (state !== ctx.state) set(state, { silent: true });
  if (tab) ctx.tab = tab;
  return true;
}

async function resume() {
  await drain();
  checkZone();
  if (!ctx.state.setupDone) { render(); return; }
  if (!sheetOpen() && !document.querySelector('#overlay-root .overlay')) render();
  syncAll();
}
onEvents(() => resume());
document.addEventListener('visibilitychange', () => { if (!document.hidden) resume(); });
plugin('App')?.addListener('appStateChange', ({ isActive }) => { if (isActive) resume(); });

onTap((tab) => tab==='weekly' ? weekly() : go(tab));

// Statusraden får en tonad bakgrund när innehållet skrollas under den.
window.addEventListener('scroll', () => document.body.classList.toggle('scrolled', window.scrollY > 8), { passive: true });

applyLook(ctx.state.settings);
checkZone();
onSystemModeChange(() => applyLook(ctx.state.settings));
render();
drain().then((changed) => { if (changed) render(); if (ctx.state.setupDone) syncAll(); });

// Ta bort Capacitors startskärm när första skärmen är ritad.
plugin('SplashScreen')?.hide?.();
