// Månadskalendern i Schema: hur varje dag gick, och vad som händer vilka dagar.
// Rena funktioner, så att de går att testa.

import { addDays, at, todayStr, parseDate } from './dates.js';
import * as wear from './wear.js';

const H = 3600000;

function lastMatching(items, predicate) {
  for (let i = items.length - 1; i >= 0; i--) {
    if (predicate(items[i])) return items[i];
  }
}

export function visitTime(visit) {
  return Number.isFinite(visit.timestamp) && visit.time ? visit.timestamp : +at(visit.date, visit.time || '09:00');
}

export function nextVisit(state, now = Date.now()) {
  const today = todayStr(new Date(now));
  return state.appointments
    .filter(a => a.time ? visitTime(a) + 60000 > now : a.date >= today)
    .sort((a, b) => visitTime(a) - visitTime(b))[0];
}

// Hur det gick en dag. met = målet nått, missed = under målet, today = pågår, future, none = före spårningen.
export function dayStatus(state, date, now = Date.now()) {
  const today = todayStr(new Date(now));
  if (date > today) return { status: 'future' };
  if ((state.retainer && date >= state.retainer.since) ||
      state.retainerPeriods?.some(period => period.since <= date && date < period.until) || state.retainerNights?.[date]) {
    const night = !!(state.retainerNights || {})[date];
    return { status: night ? 'met' : date === today ? 'today' : 'missed', retainer: true };
  }
  const d = wear.day(state, date, now);
  if (!d) return { status: 'none' };
  const goal = state.settings.wearGoal * H;
  if (date === today) return { status: d.worn >= goal ? 'met' : 'today', pct: Math.min(1, d.worn / goal), ...d };
  // En dag som bara delvis spårades (första dagen) räknas efter andelen av målet.
  const need = d.partial ? goal * (d.span / (24 * H)) : goal;
  const pct = Math.min(1, d.worn / need);
  if (d.worn >= need) return { status: 'met', pct: 1, ...d };
  // Nära målet (högst två timmar kvar) eller långt under.
  return { status: 'missed', level: need - d.worn <= 2 * H ? 'near' : 'far', pct, ...d };
}

// Antal dagar i rad med målet nått, bakåt från igår (och idag, om målet redan är nått).
export function streak(state, now = Date.now()) {
  const today = todayStr(new Date(now));
  let n = dayStatus(state, today, now).status === 'met' ? 1 : 0;
  for (let d = addDays(today, -1), i = 0; i < 2000; d = addDays(d, -1), i++) {
    if (dayStatus(state, d, now).status !== 'met') break;
    n++;
  }
  return n;
}

// Vad som händer en dag: byte till en skena, tandläkarbesök, vilken skena som används.
export function dayEvents(state, sched, date) {
  const ev = { change: null, plannedChange: false, appts: [], aligner: null, finish: false };
  if (sched) {
    const actual = lastMatching(sched.changes, change => change.date === date);
    if (actual && (actual.idx > 0 || actual !== sched.changes[0])) ev.change = actual.idx;
    if (!state.retainer && !sched.paused) {
      const planned = sched.list.find(item => item.status === 'upcoming' && item.plannedStart === date);
      if (ev.change == null && planned) { ev.change = planned.idx; ev.plannedChange = true; }
      ev.finish = sched.finishDate === date;
    }
    if (!state.retainer || date < state.retainer.since) ev.aligner = alignerOn(sched, date);
  }
  ev.appts = state.appointments.filter((a) => a.date === date);
  return ev;
}

// Rutorna för en månad, med tomma platser före den första. weekStart 1 = måndag, 0 = söndag.
export function monthGrid(y, m, weekStart = 1) {
  const first = new Date(y, m, 1);
  const lead = (first.getDay() - weekStart + 7) % 7;
  const days = new Date(y, m + 1, 0).getDate();
  const cells = Array(lead).fill(null);
  for (let d = 1; d <= days; d++) cells.push(`${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  return cells;
}

// Sammanfattning av en månad: dagar med målet nått av de dagar som har gått.
export function monthSummary(state, y, m, now = Date.now()) {
  let met = 0, counted = 0;
  for (const d of monthGrid(y, m)) {
    if (!d) continue;
    const s = dayStatus(state, d, now).status;
    if (s === 'met' || s === 'missed') { counted++; if (s === 'met') met++; }
  }
  return { met, counted };
}

// Vilken skena varje dag tillhör, för färgbandet under dagarna i kalendern.
export function alignerOn(sched, date) {
  if (!sched) return null;
  const actual = lastMatching(sched.changes, change => change.date <= date);
  const next = sched.changes.find(change => change.date > date);
  if (actual && date <= sched.today) return { ...sched.list[actual.idx], start: actual.date, end: next?.date || sched.current.end };
  if (date > sched.today && sched.paused) return null;
  if (date > sched.today) {
    const next = lastMatching(sched.list, item => item.status === 'upcoming' && item.plannedStart <= date);
    if (next) return { ...next, start: next.plannedStart, end: sched.list[next.idx + 1]?.plannedStart || sched.finishDate };
  }
  return sched.list.find((it) => it.start && it.start <= date && (!it.end || date < it.end)) || null;
}

export const monthOf = (date) => { const d = parseDate(date); return { y: d.getFullYear(), m: d.getMonth() }; };
