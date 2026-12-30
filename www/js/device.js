import { remaining, activeBreak, breakDeadline, breakFollowups, startBreak, preferredPause, extendBreak } from './routine.js';
// Kopplingen till telefonen utanför webbvyn: widgeten, Live Activity, snabbvalen på appikonen,
// Siri och Genvägar (allt via WidgetData i NativeBridge.swift) och iPhonens kalender (CalendarSync).
// I en vanlig webbläsare finns inga av dem, och då gör funktionerna här ingenting.

import { plugin } from './native.js';
import { schedule } from './schedule.js';
import * as wear from './wear.js';
import { todayStr, at, parseDate, addDays } from './dates.js';
import { visitTime } from './calendar.js';
import { t, getLang } from './i18n.js';

// Det widgeten, Live Activity och snabbvalen behöver. Läses av BracePayload i WearShared.swift.
export function payload(state, now = Date.now()) {
  if (!state.setupDone) return null;
  const s = schedule(state, todayStr(new Date(now)));
  if (!s) return null;
  const o = wear.currentOut(state);
  const followups = breakFollowups(state.settings);
  const midnight = +parseDate(todayStr(new Date(now)));
  const from = Math.max(midnight, state.wearSince || midnight);
  // A stable origin lets the watch tick locally without a bridge write every second.
  const closed = state.out.reduce((sum, p) => sum + (p.e == null ? 0 :
    Math.max(0, Math.min(now,p.e) - Math.max(from,p.s))), 0);
  const week = wear.lastDays(state,8,now).slice(0,7)
    .map(d => d.partial || d.worn == null ? -1 : d.worn);
  return {
    watch: state.retainer ? null : {
      origin: from + closed, day: midnight, goal: state.settings.wearGoal,
      theme: state.settings.theme || 'green', week,
    },
    v: 1,
    idx: s.curIdx + 1,
    total: s.total,
    next: !s.paused && !state.retainer ? s.next?.plannedStart ?? null : null,
    finish: !s.paused && !state.retainer ? s.finishDate : null,
    treatmentPaused: !!s.paused,
    changeTime: state.settings.changeTime,
    out: o ? o.s : null,
    inSince: o ? null : wear.inSince(state) || null,
    outMinutes: followups.minutes,
    pauseMinutes: preferredPause(state.settings),
    deferNotifications: !!state.settings.deferNotifications,
    repeatBreak: followups.count > 0,
    pauseFollowups: followups.count,
    pauseLeft: remaining(state,now).left,
    pauseAt: now,
    until: breakDeadline(state),
    cleanAtNight: !!activeBreak(state)?.night,
    retainer: state.retainer ? state.retainer.time : null,
    lang: getLang(),
    at: now,
  };
}

let lastJson;
let widgetWrites=Promise.resolve();
export async function syncWidget(state) {
  const W = plugin('WidgetData');
  if (!W) return;
  const p = payload(state);
  const json = p ? JSON.stringify({ ...p, at: 0, pauseAt:0, pauseLeft:Math.floor(p.pauseLeft/60000) }) : '';
  // Serialize bridge writes, including retries after a failed update.
  widgetWrites=widgetWrites.then(async()=>{
    if(json===lastJson)return;
    try {
      await W.set({json:p?JSON.stringify(p):''});
      lastJson=json;
    } catch (e) {
      lastJson=undefined;
      console.warn('Widgeten kunde inte uppdateras',e);
    }
  });
  return widgetWrites;
}

// Det som gjorts i widgeten, med Siri eller med snabbvalen medan appen var stängd: [{ t: 'out'|'in', at } | { t: 'tab', v }].
export async function takeEvents() {
  const W = plugin('WidgetData');
  if (!W) return [];
  try {
    const res = await W.take();
    return Array.isArray(res?.events) ? res.events : [];
  } catch { return []; }
}

export async function acknowledgeEvents(ids) {
  if (ids.length) await plugin('WidgetData')?.acknowledge?.({ ids });
}

export async function clearDeviceEvents() {
  await plugin('WidgetData')?.clearEvents?.();
  lastJson = undefined;
}

export function onEvents(cb) {
  plugin('WidgetData')?.addListener?.('events', () => cb());
}

// Lägger in händelserna i appens data. Returnerar ny data och vilken flik som ska visas (om någon).
export function applyEvents(state, events) {
  let st = state;
  let tab = null;
  const accepted = new Set(state.deviceEventIds || []);
  for (const e of events) {
    if (e.id && accepted.has(e.id)) continue;
    if (e.id) accepted.add(e.id);
    if (e.t === 'out' && !st.retainer && !wear.currentOut(st)) {
      const now=Number(e.at)||Date.now();
      st=Number.isInteger(e.minutes)&&e.minutes>0&&e.minutes<=1440
        ? startBreak(st,e.minutes,now) : wear.takeOut(st,now);
    }
    else if (e.t === 'extend' && !st.retainer && Number.isFinite(e.start) && wear.currentOut(st)?.s === e.start && Number.isFinite(e.at) && e.at >= e.start) {
      // Only accept the next deadline for this pause. A replay must not add another five minutes.
      const extended = extendBreak(st,e.at);
      if (extended.routine.finish === e.until) st = extended;
    }
    else if (e.t === 'in') st = wear.putIn(st, Number(e.at) || Date.now());
    else if (e.t === 'tab' && e.v) tab = String(e.v);
  }
  if (accepted.size > (state.deviceEventIds?.length || 0)) st = { ...st, deviceEventIds: [...accepted].slice(-256) };
  return { state: st, tab };
}

// Kalendern: bytesdagar, sista skenan och besök framåt i tiden, i en egen kalender som heter Brace Yourself.
export function calendarEvents(state, now = Date.now()) {
  const today = todayStr(new Date(now));
  const s = schedule(state, today);
  if (!s) return [];
  const ev = [];
  for (const it of s.list) {
    if (s.paused || state.retainer || it.status !== 'upcoming' || it.plannedStart < today) continue;
    const ms = at(it.plannedStart, state.settings.changeTime).getTime();
    ev.push({ id: `byte-${it.idx}`, title: t`Byt till skena ${it.idx + 1}`, start: ms, end: ms + 15 * 60000, allDay: false, notes: t('Från Brace Yourself') });
  }
  if (s.finishDate >= today && !state.retainer && !s.paused) {
    const ms = at(s.finishDate, '09:00').getTime();
    ev.push({ id: 'klar', title: t('Sista skenan klar'), start: ms, end: ms + 3600000, allDay: true, notes: t('Från Brace Yourself') });
  }
  for (const a of state.appointments) {
    if (a.time ? visitTime(a) + 3600000 < now : a.date < today) continue;
    ev.push(appointmentEvent(a));
  }
  return ev;
}

export function appointmentEvent(a) {
  const start = a.time ? visitTime(a) : +parseDate(a.date);
  const end = a.time ? start + 3600000 : +parseDate(addDays(a.date, 1));
  return { id: `besok-${a.id}`, title: a.title || t('Tandläkarbesök'), start, end,
    ...(a.time && a.zone ? { timeZone: a.zone } : {}),
    allDay: !a.time, location: a.address || '', notes: [a.dentist, a.clinic, a.phone, a.note].filter(Boolean).join('\n') };
}

let lastCal = '';
let calendarWrites = Promise.resolve();
export function syncCalendar(state, { force = false } = {}) {
  const C = plugin('CalendarSync');
  if (!C || !state.settings.calendar) return Promise.resolve({ ok: false });
  const events = calendarEvents(state);
  const key = JSON.stringify(events);
  calendarWrites = calendarWrites.then(async () => {
    if (!force && key === lastCal) return { ok: true };
    try {
      await C.sync({ events });
      lastCal = key;
      return { ok: true };
    } catch (e) {
      return { ok: false, denied: /denied/i.test(String(e?.code || e?.message)) };
    }
  });
  return calendarWrites;
}

export function removeCalendar() {
  const C = plugin('CalendarSync');
  calendarWrites = calendarWrites.then(async () => {
    lastCal = '';
    try {
      await C?.remove();
      return { ok: true };
    } catch (e) {
      return { ok: false, denied: /denied/i.test(String(e?.code || e?.message)) };
    }
  });
  return calendarWrites;
}
