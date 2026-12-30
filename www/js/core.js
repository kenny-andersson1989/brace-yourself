// Appens gemensamma tillstånd. Skärmarna läser ctx.state och ändrar det med ctx.set().

import * as store from './store.js';
import { tr } from './i18n.js';
import { toast } from './ui.js';
import { schedule } from './schedule.js';
import { reschedule } from './notify.js';
import { todayStr } from './dates.js';
import { syncWidget, syncCalendar } from './device.js';

const profile = store.loadProfile();
export const ctx = {
  state: profile.state,
  storageError: profile.error,
  tab: 'idag',
  get sched() { return schedule(this.state, todayStr()); },
  render: () => {},
};

let notifyTimer;
export function set(next, { silent = false } = {}) {
  const candidate = typeof next === 'function' ? next(ctx.state) : next;
  try {
    if (ctx.storageError) throw ctx.storageError;
    if (ctx.restoring) throw new Error('Restore in progress');
    store.save(candidate);
  } catch (error) {
    toast(tr('Det gick inte att spara. Försök igen.', 'Could not save. Try again.'));
    throw error;
  }
  ctx.state = candidate;
  if (!silent) ctx.render();
  clearTimeout(notifyTimer);
  notifyTimer = setTimeout(() => syncAll(), 400);
}

// Påminnelser, widget och kalender följer med varje ändring.
export function syncAll({ recheckCalendar = false } = {}) {
  if (ctx.storageError || (ctx.state.setupDone && !ctx.sched)) return;
  reschedule(ctx.state);
  syncWidget(ctx.state);
  syncCalendar(ctx.state, { force: recheckCalendar });
}

export function go(tab) {
  ctx.tab = tab;
  ctx.render({ scrollTop: true });
}

// Skärmarna registrerar sina knappar här: data-act="namn" i HTML kör actions.namn(dataset, element, event).
export const actions = {};
export const register = (obj) => Object.assign(actions, obj);
