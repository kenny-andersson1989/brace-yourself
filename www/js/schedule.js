// Räknar ut alla skenors datum utifrån inställningarna och de byten som faktiskt gjorts.
// Grundregel: en skena varar sitt intervall plus eventuella extra dagar. Behålls den längre,
// eller är bytet försenat, flyttas alla senare skenor lika många dagar.

import { addDays, diffDays, maxDate, todayStr } from './dates.js';

// Alla skenor i ordning, över alla omgångar (huvudbehandling + eventuella extra omgångar).
export function flatten(phases) {
  const list = [];
  for (const p of phases) {
    for (let n = 1; n <= p.count; n++) {
      list.push({ idx: list.length, phaseId: p.id, phaseName: p.name, n, of: p.count, interval: p.interval });
    }
  }
  return list;
}

const byChangeDate = (a, b) => a.date.localeCompare(b.date) || (a.at || 0) - (b.at || 0);

export function schedule(state, today = todayStr()) {
  const list = flatten(state.phases);
  if (!list.length || !state.changes.length) return null;

  // Senaste startdatum för varje skena som faktiskt använts.
  const changes = [...state.changes].sort(byChangeDate);
  const cur = changes[changes.length - 1];
  const curIdx = Math.min(cur.idx, list.length - 1);
  const started = {};
  for (const c of changes) started[c.idx] = c;

  const extra = state.extra || {};
  const dates = state.plannedDates || {};
  // Pausad behandling: nuvarande skena förlängs med de dagar pausen har pågått.
  const pausedDays = state.pause ? Math.max(0, diffDays(state.pause.since, today)) : 0;
  const lengthOf = (i) => list[i].interval + (extra[i] || 0) + (i === curIdx ? pausedDays : 0);
  const anchor = (i) => dates[i] ? addDays(dates[i], pausedDays) : null;

  // Tidigare skenor: start enligt historiken, slut när nästa byte gjordes.
  for (let i = 0; i < curIdx; i++) {
    const it = list[i];
    it.start = started[i]?.date || null;
    it.actualStart = it.start;
    it.plannedStart = started[i]?.plannedDate || dates[i] || null;
    // Utan känt startdatum (skenor från före appen) vet vi inte heller när den byttes.
    const next = it.start ? changes.find((c) => c.idx > i && c.date >= it.start) : null;
    it.end = next ? next.date : null;
    it.status = 'done';
  }

  const curItem = list[curIdx];
  curItem.start = cur.date;
  curItem.actualStart = cur.date;
  curItem.plannedStart = cur.plannedDate || dates[curIdx] || null;
  const isLast = curIdx === list.length - 1;
  curItem.plannedEnd = (!isLast && anchor(curIdx + 1)) || addDays(cur.date, lengthOf(curIdx));
  curItem.status = 'current';
  const overdueDays = isLast ? 0 : Math.max(0, diffDays(curItem.plannedEnd, today));
  // Ett försenat byte flyttar resten av schemat till idag.
  curItem.end = isLast ? curItem.plannedEnd : maxDate(curItem.plannedEnd, today);

  let plannedStart = curItem.plannedEnd;
  for (let i = curIdx + 1; i < list.length; i++) {
    const previous = list[i - 1];
    const it = list[i];
    const fixed = anchor(i);
    it.actualStart = started[i]?.date || null;
    it.plannedStart = fixed || plannedStart;
    it.start = fixed && i > curIdx + 1 ? maxDate(fixed, addDays(previous.start, 1)) : previous.end;
    previous.end = it.start;
    it.end = addDays(it.start, lengthOf(i));
    it.status = 'upcoming';
    plannedStart = addDays(it.plannedStart, lengthOf(i));
  }

  const dayOf = diffDays(curItem.start, today) + 1;
  const curLength = Math.max(1, diffDays(curItem.start, curItem.plannedEnd));
  const finished = isLast && diffDays(curItem.plannedEnd, today) >= 0;
  const progress = Math.min(1, (curIdx + Math.min(1, Math.max(0, (dayOf - 1) / curLength))) / list.length);

  return {
    list,
    current: curItem,
    next: isLast ? null : list[curIdx + 1],
    curIdx,
    dayOf,
    curLength,
    daysToChange: isLast ? diffDays(today, curItem.plannedEnd) : diffDays(today, curItem.end),
    overdueDays,
    changeDue: !state.pause && !isLast && diffDays(curItem.end, today) >= 0,
    paused: state.pause ? { since: state.pause.since, days: pausedDays } : null,
    finishDate: list[list.length - 1].end,
    finished,
    progress,
    total: list.length,
  };
}

// --- Åtgärder. Alla returnerar ett nytt state-objekt. ---

const stamp = () => Date.now();

export function changeTo(state, idx, date = todayStr(), note) {
  const changes = [...state.changes, { idx, date, at: stamp(), ...(note ? { note } : {}) }];
  return { ...state, changes };
}

export function updatePhase(state, phaseIndex, phase) {
  const previous = state.phases[phaseIndex];
  const first = state.phases.slice(0, phaseIndex).reduce((sum, item) => sum + item.count, 0);
  const end = first + previous.count;
  const count = phase?.count ?? 0;
  const recalculate = phase && phase.interval !== previous.interval;
  const curIdx = recalculate ? schedule(state).curIdx : -1;
  const plannedDates = {};
  for (const [key, date] of Object.entries(state.plannedDates || {})) {
    const idx = Number(key);
    if (recalculate && idx >= first && idx > curIdx) continue;
    if (idx < first || (idx < end && idx < first + count)) plannedDates[idx] = date;
    else if (idx >= end) plannedDates[idx + count - previous.count] = date;
  }
  const phases = [...state.phases];
  phases.splice(phaseIndex, 1, ...(phase ? [phase] : []));
  return { ...state, phases, plannedDates };
}

// An explicit date anchors the plan. Corrections can keep the next anchor or rebuild from the edited date.
export function editChangeDate(state, idx, kind, date, recalculate, today = todayStr()) {
  const before = schedule(state, today);
  const item = before?.list[idx];
  if (!item || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(+new Date(date)) || new Date(date).toISOString().slice(0, 10) !== date) return null;

  const actual = kind !== 'planned';
  const register = kind === 'register';
  const plannedDates = { ...state.plannedDates };
  let changes = state.changes;
  const history = [...changes].sort(byChangeDate);
  const position = history.map(c => c.idx).lastIndexOf(idx);
  const record = history[position];
  if (actual) {
    if (date > today) return null;
    if (register) {
      if (before.next?.idx !== idx || before.paused || date < before.current.start) return null;
    } else {
      if (!record) return null;
      const earlier = history.slice(0, position).reverse().find(c => c.idx !== idx);
      const later = history.slice(position + 1).find(c => c.idx !== idx);
      if ((earlier && date < earlier.date) || (later && date > later.date)) return null;
    }
    const updated = { ...(register ? { idx, at: stamp() } : record), date };
    if (item.plannedStart && (register || item.status !== 'upcoming')) {
      updated.plannedDate = item.plannedStart;
      delete plannedDates[idx];
    }
    changes = register ? changes.filter(c => c.idx !== idx).concat(updated) :
      changes.flatMap(c => c === record ? [updated] : c.idx === idx ? [] : [c]);
  } else {
    const previous = before.list[idx - 1];
    const lower = previous?.status === 'upcoming' ? previous.plannedStart : previous?.plannedStart || previous?.start;
    const following = before.list[idx + 1];
    const upper = following?.plannedStart || following?.start;
    if ((lower && date <= lower) || (item.status === 'upcoming' && date < today) ||
        (upper && date >= upper && (!recalculate || idx < before.curIdx))) return null;
    if (record && item.status !== 'upcoming') {
      changes = changes.map(change => change === record ? { ...change, plannedDate: date } : change);
    } else {
      plannedDates[idx] = item.status === 'upcoming' ? addDays(date, -(before.paused?.days || 0)) : date;
    }
  }

  const updated = { ...state, changes, plannedDates };
  const currentIdx = register ? idx : before.curIdx;
  const current = schedule(updated, today);
  if (current.curIdx !== currentIdx) return null;
  const nextIdx = Math.max(idx, currentIdx) + 1;
  if (!before.list[nextIdx]) return updated;
  const pausedDays = current.paused?.days || 0;
  if (!recalculate) {
    plannedDates[nextIdx] = addDays(before.list[nextIdx].plannedStart, -pausedDays);
  } else {
    for (const key of Object.keys(plannedDates)) {
      if (Number(key) >= nextIdx) delete plannedDates[key];
    }
    if (idx <= currentIdx) {
      let start = date;
      for (let i = idx; i < nextIdx; i++) start = addDays(start, before.list[i].interval + (state.extra?.[i] || 0));
      const planned = maxDate(start, addDays(current.current.start, 1));
      const intervalEnd = addDays(current.current.start, current.current.interval + (state.extra?.[currentIdx] || 0));
      if (planned !== intervalEnd) plannedDates[nextIdx] = planned;
    }
  }
  return updated;
}

export function keepLonger(state, idx, days) {
  const interval = flatten(state.phases)[idx].interval;
  const extra = { ...(state.extra || {}) };
  // En skena varar alltid minst en dag.
  const old = extra[idx] || 0;
  extra[idx] = Math.max(1 - interval, old + days);
  const plannedDates = { ...state.plannedDates };
  for (const key of Object.keys(plannedDates)) {
    if (Number(key) > idx) plannedDates[key] = addDays(plannedDates[key], extra[idx] - old);
  }
  return { ...state, extra, plannedDates };
}

// Pausa behandlingen (sjukdom, väntar på ny skena). Schemat står still tills pausen avslutas.
export function pause(state, date = todayStr()) {
  return state.pause ? state : { ...state, pause: { since: date } };
}

// Avsluta pausen: dagarna läggs på nuvarande skena, så att alla senare byten flyttas lika mycket.
export function resume(state, today = todayStr()) {
  if (!state.pause) return state;
  const days = Math.max(0, diffDays(state.pause.since, today));
  const sched = schedule({ ...state, pause: null }, today);
  const next = { ...state, pause: null };
  return sched && days ? keepLonger(next, sched.curIdx, days) : next;
}

// Behåll till ett visst datum: sätter de extra dagarna så att bytet hamnar på datumet.
export function keepUntil(state, sched, date) {
  return keepLonger(state, sched.curIdx, diffDays(sched.current.plannedEnd, date));
}
