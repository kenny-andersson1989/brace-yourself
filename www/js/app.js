import { allowsMotion, previewMode } from './motion.js';
import { weekly } from './studio.js';
// Startpunkt: menyn, ritning av skärmar och gemensam hantering av klick och fält.

import { ctx, set, go, actions, register, syncAll } from './core.js';
import { takeEvents, acknowledgeEvents, applyEvents, onEvents } from './device.js';
import { t, tr } from './i18n.js';
import { todayStr } from './dates.js';
import { applyLook, onSystemModeChange } from './appearance.js';
import { icon, closeSheet, sheetOpen, toast } from './ui.js';
import { onTap } from './notify.js';
import { plugin, clearExports } from './native.js';
import { finishRestore } from './store.js';
import { restoreMarker } from './photos.js';
import * as setupScreen from './screens/setup.js';
import * as today from './screens/today.js';
import * as planScreen from './screens/plan.js';
import * as photosScreen from './screens/photosView.js';
import * as logScreen from './screens/log.js';
import * as more from './screens/more.js';

const TABS = [
  { id: 'idag', label: 'Överblick', icon: 'home', screen: today },
  { id: 'schema', label: 'Kalender', icon: 'calendar', screen: planScreen },
  { id: 'foton', label: 'Foton', icon: 'camera', screen: photosScreen },
  { id: 'logg', label: 'Min resa', icon: 'aligner', screen: logScreen },
  { id: 'mer', label: 'Inställningar', icon: 'settings', screen: more },
];

if(previewMode==='studio')document.documentElement.dataset.preview='studio';
const view = document.getElementById('view');
const tabs = document.getElementById('tabs');
let lastTab = null;

function render({ scrollTop = false } = {}) {
  const h=new Date().getHours();
  document.documentElement.dataset.daypart=h<6||h>=21?'night':h<11?'morning':h>=17?'evening':'day';
  if (ctx.storageError || (ctx.state.setupDone && !ctx.sched)) {
    document.body.classList.add('no-tabs');
    tabs.innerHTML = '';
    view.dataset.page = 'setup';
    view.innerHTML = `<section class="card"><h1 class="h2">${tr('Behandlingsplanen kunde inte läsas', 'Could not read the treatment plan')}</h1>
      <p class="soft">${tr('Försök läsa uppgifterna igen eller läs in en säkerhetskopia.', 'Try reading your data again or restore a backup.')}</p>
      <button class="btn" data-act="retry-profile">${tr('Försök igen', 'Try again')}</button>
      <label class="btn ghost">${tr('Läs in säkerhetskopia', 'Restore backup')}<input type="file" accept="application/json,.json" class="sr-only" data-restore></label></section>`;
    return;
  }
  const setup = !ctx.state.setupDone;
  document.body.classList.toggle('no-tabs', setup || !!document.querySelector('#overlay-root .overlay'));
  const tab = TABS.find((t) => t.id === ctx.tab) || TABS[0];
  const screen = setup ? setupScreen : tab.screen;
  if (lastTab === 'idag' && screen !== today) today.unmount();
  if(lastTab==='logg' && screen!==logScreen)logScreen.leave();
  const first = lastTab !== (setup ? 'setup' : tab.id);
  lastTab = setup ? 'setup' : tab.id;

  // Behåll fokus och markör i ett fält om skärmen ritas om medan man skriver.
  const active = document.activeElement;
  const keepId = active && view.contains(active) && active.matches('textarea,input:not([type=checkbox]):not([type=time]):not([type=date])') && active.id ? active.id : null;
  const y = window.scrollY;

  view.dataset.page = setup ? 'setup' : tab.id;
  view.innerHTML = screen.render();
  if (first && allowsMotion()) {
    view.animate([{ opacity: .55, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.7,.3,1)' });
  }
  if (scrollTop || first) window.scrollTo(0, 0); else window.scrollTo(0, y);
  if (keepId) document.getElementById(keepId)?.focus({ preventScroll: true });

  // Låt pågående ikonrörelser fortsätta när enbart sidans innehåll uppdateras.
  const navigating = first || scrollTop;
  if (navigating || tabs.lang !== document.documentElement.lang) renderTabs(setup ? null : tab, navigating);
  screen.mounted?.({ first });
}
ctx.render = render;

function renderTabs(tab, navigating) {
  const before = tabs.querySelector('[aria-current="page"]')?.getBoundingClientRect();
  tabs.lang = document.documentElement.lang;
  tabs.setAttribute('aria-label', t('Huvudmeny'));
  tabs.innerHTML = !tab ? '' : TABS.map((x) => {
    const label = t(x.label);
    return `<button data-act="tab" data-tab="${x.id}" ${x.id === tab.id ? 'aria-current="page"' : ''} aria-label="${label}">${icon(x.icon, 20, 1.55)}<span>${label}</span></button>`;
  }).join('');
  if (navigating && before?.width && tab && allowsMotion()) {
    const target=tabs.querySelector('[aria-current="page"]');
    const after=target.getBoundingClientRect();
    if(after.width){
      target.style.setProperty('--shift',(before.left-after.left)+'px');
      target.style.setProperty('--stretch',String(before.width/after.width));
      target.classList.add('tab-arrival');
    }
  }
}

register({
  tab: ({ tab }) => go(tab),
  'retry-profile': () => location.reload(),
  'close-sheet': () => closeSheet(),
});

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = actions[el.dataset.act];
  if (!fn) return;
  e.preventDefault();
  try { Promise.resolve(fn({ ...el.dataset }, el, e)).catch(console.error); }
  catch (error) { console.error(error); }
});

// Keep the sheet's glass background behind the iOS keyboard while its fields scroll above it.
function updateKeyboardInset() {
  const viewport = window.visualViewport;
  if (!viewport) return;
  const bottom = viewport.scale === 1 ? window.innerHeight - viewport.height - viewport.offsetTop : 0;
  document.documentElement.style.setProperty('--keyboard-inset', Math.max(0, bottom) + 'px');
}
window.visualViewport?.addEventListener('resize', updateKeyboardInset);
window.visualViewport?.addEventListener('scroll', updateKeyboardInset);

document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.dataset.bind) setupScreen.bind(el);
  if (el.dataset.note != null) logScreen.onNoteInput(el);
});

document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset.bind) setupScreen.bind(el);
  if (el.matches('[data-remind],[data-setting],[data-clean],[data-retainer],[data-calendar]')) {
    more.onSettingChange(el);
    if(el.type==='checkbox' && el.closest('.switch')){
      const current=document.getElementById(el.id);
      current?.classList.add(el.checked?'switch-on':'switch-off');
      current?.addEventListener('animationend',()=>current.classList.remove('switch-on','switch-off'),{once:true});
    }
  }
  if (el.dataset.restore != null) more.onRestore(el);
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && sheetOpen()) closeSheet();
});

setInterval(()=>{if(ctx.tab==='idag'&&!document.hidden)today.tick();},1000);

// Telefonens lokala tid kan ändras även medan appen är öppen.
let offset = new Date().getTimezoneOffset();
let localDay = todayStr();
setInterval(() => {
  if (document.hidden || !ctx.state.setupDone) return;
  if (new Date().getTimezoneOffset() !== offset || todayStr() !== localDay) return resume();
  if (ctx.tab === 'idag' && !sheetOpen() && !document.querySelector('#overlay-root .overlay')) render();
}, 30000);

// Hämtar det som gjorts i widgeten, med Siri eller snabbvalen medan appen var stängd.
let drainQueue = Promise.resolve();
function drain() {
  const drainEvents = async () => {
    if (ctx.storageError || ctx.restoring || !ctx.state.setupDone || !ctx.sched) return;
    const events = await takeEvents();
    if (!events.length) return;
    const { state, tab } = applyEvents(ctx.state, events);
    if (state !== ctx.state) set(state, { silent: true });
    if (tab) ctx.tab = tab;
    await acknowledgeEvents(events.map(event => event.id).filter(Boolean));
  };
  const pending = drainQueue.then(drainEvents);
  drainQueue = pending.catch(console.error);
  return pending;
}

async function resume() {
  try { await drain(); } catch (error) { console.error(error); }
  offset = new Date().getTimezoneOffset();
  localDay = todayStr();
  if (!ctx.state.setupDone) { render(); return; }
  if (!sheetOpen() && !document.querySelector('#overlay-root .overlay')) render();
  syncAll({ recheckCalendar: true });
}
onEvents(() => resume());
document.addEventListener('visibilitychange', () => { if (!document.hidden) resume(); });
plugin('App')?.addListener('appStateChange', ({ isActive }) => { if (isActive) resume(); });

onTap(tab=>{
  if(tab==='weekly')return weekly();
  if(tab.startsWith('change:')){
    const target=Number(tab.slice(7));
    if(ctx.sched?.curIdx===target)return go('foton');
    go('idag');
    if(ctx.sched?.next?.idx===target && !ctx.sched.paused && !ctx.state.retainer)actions['change-now']();
    return;
  }
  if(tab.startsWith('visit:')){
    go('schema');
    const id = tab.slice(6);
    if (ctx.state.appointments.some(visit => visit.id === id)) actions.prepare({ id });
    else toast(tr('Besöket finns inte längre.', 'This visit no longer exists.'));
    return;
  }
  go(tab);
});

// Statusraden får en tonad bakgrund när innehållet skrollas under den.
window.addEventListener('scroll', () => document.body.classList.toggle('scrolled', window.scrollY > 8), { passive: true });

async function start() {
  ctx.restoring = true;
  try {
    const restored = await finishRestore(restoreMarker);
    if (restored) {
      ctx.state = restored;
      ctx.storageError = null;
    }
  } catch (error) { ctx.storageError = error; }
  finally { ctx.restoring = false; }
  applyLook(ctx.state.settings);
  onSystemModeChange(() => applyLook(ctx.state.settings));
  render();
  clearExports();
  resume().catch(console.error);
  plugin('SplashScreen')?.hide?.();
}

start();
