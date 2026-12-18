// Appens gemensamma tillstånd. Skärmarna läser ctx.state och ändrar det med ctx.set().

import * as store from './store.js';
import { schedule } from './schedule.js';
import { reschedule } from './notify.js';
import { todayStr } from './dates.js';
import { syncWidget, syncCalendar } from './device.js';

export const ctx = {
  state: store.load(),
  tab: 'idag',
  get sched() { return schedule(this.state, todayStr()); },
  render: () => {},
};

let notifyTimer;
export function set(next, { silent = false } = {}) {
  ctx.state = typeof next === 'function' ? next(ctx.state) : next;
  store.save(ctx.state);
  if (!silent) ctx.render();
  clearTimeout(notifyTimer);
  notifyTimer = setTimeout(() => syncAll(), 400);
}

// Påminnelser, widget och kalender följer med varje ändring.
export function syncAll() {
  reschedule(ctx.state);
  syncWidget(ctx.state);
  syncCalendar(ctx.state);
}

export function go(tab) {
  ctx.tab = tab;
  ctx.render({ scrollTop: true });
}

// Skärmarna registrerar sina knappar här: data-act="namn" i HTML kör actions.namn(dataset, element, event).
export const actions = {};
export const register = (obj) => Object.assign(actions, obj);
