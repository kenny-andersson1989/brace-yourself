// Bärtid. Appen sparar bara när skenan är ute: [{ s: start-ms, e: slut-ms eller null }].
// Bärtid för en dag = dagens tid (sedan spårningen började) minus tiden skenan var ute.

import { parseDate, addDays, todayStr } from './dates.js';

export const isOut = (state) => {
  const last = state.out[state.out.length - 1];
  return !!last && last.e == null;
};

export const currentOut = (state) => (isOut(state) ? state.out[state.out.length - 1] : null);

export function takeOut(state, now = Date.now()) {
  if (isOut(state)) return state;
  return { ...state, out: [...state.out, { s: now, e: null }] };
}

export function putIn(state, now = Date.now()) {
  if (!isOut(state)) return state;
  const out = state.out.slice();
  const last = out[out.length - 1];
  // Kortare än en minut räknas som ett feltryck och sparas inte.
  if (now - last.s < 60000) out.pop();
  else out[out.length - 1] = { ...last, e: now };
  if (state.routine || state.eatingUntil) return { ...state, out, routine:null, eatingUntil:null };
  return { ...state, out };
}

// Senaste gången skenan sattes i (eller när spårningen började).
export function inSince(state) {
  for (let i = state.out.length - 1; i >= 0; i--) if (state.out[i].e != null) return state.out[i].e;
  return state.wearSince;
}

function overlap(a1, a2, b1, b2) {
  return Math.max(0, Math.min(a2, b2) - Math.max(a1, b1));
}

// { worn, out, span } i ms för en dag. null om dagen ligger före spårningens start.
export function day(state, dateStr, now = Date.now()) {
  const start = parseDate(dateStr).getTime();
  const end = parseDate(addDays(dateStr, 1)).getTime();
  const from = Math.max(start, state.wearSince || start);
  const to = Math.min(end, now);
  if (to <= from) return null;
  let out = 0;
  for (const o of state.out) out += overlap(from, to, o.s, o.e ?? now);
  const span = to - from;
  return { worn: span - out, out, span, partial: to < end || from > start };
}

export function lastDays(state, n, now = Date.now()) {
  const today = todayStr(new Date(now));
  const res = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = addDays(today, -i);
    res.push({ date: d, ...(day(state, d, now) || { worn: null }) });
  }
  return res;
}

// Snitt över hela dagar (inte idag).
export function average(state, n, now = Date.now()) {
  const days = lastDays(state, n + 1, now).slice(0, -1).filter((d) => d.worn != null && !d.partial);
  if (!days.length) return null;
  return days.reduce((s, d) => s + d.worn, 0) / days.length;
}

// Antal gånger skenan tagits ut idag.
export function outCountToday(state, now = Date.now()) {
  const start = parseDate(todayStr(new Date(now))).getTime();
  return state.out.filter((o) => o.s >= start).length;
}

// Snitt per skena, för rapporten.
export function averageBetween(state, fromStr, toStr, now = Date.now()) {
  let sum = 0, n = 0;
  for (let d = fromStr; d < toStr; d = addDays(d, 1)) {
    const r = day(state, d, now);
    if (r && !r.partial) { sum += r.worn; n++; }
  }
  return n ? sum / n : null;
}
