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

export function schedule(state, today = todayStr()) {
  const list = flatten(state.phases);
  if (!list.length || !state.changes.length) return null;

  // Senaste startdatum för varje skena som faktiskt använts.
  const changes = [...state.changes].sort((a, b) => (a.date === b.date ? a.at - b.at : a.date < b.date ? -1 : 1));
  const cur = changes[changes.length - 1];
  const curIdx = Math.min(cur.idx, list.length - 1);
  const started = {};
  for (const c of changes) started[c.idx] = c.date;

  const extra = state.extra || {};
  // Pausad behandling: nuvarande skena förlängs med de dagar pausen har pågått.
  const pausedDays = state.pause ? Math.max(0, diffDays(state.pause.since, today)) : 0;
  const lengthOf = (i) => list[i].interval + (extra[i] || 0) + (i === curIdx ? pausedDays : 0);

  // Tidigare skenor: start enligt historiken, slut när nästa byte gjordes.
  for (let i = 0; i < curIdx; i++) {
    const it = list[i];
    it.start = started[i] || null;
    // Utan känt startdatum (skenor från före appen) vet vi inte heller när den byttes.
    const next = it.start ? changes.find((c) => c.idx > i && c.date >= it.start) : null;
    it.end = next ? next.date : null;
    it.status = 'done';
  }

  const curItem = list[curIdx];
  curItem.start = cur.date;
  curItem.plannedEnd = addDays(cur.date, lengthOf(curIdx));
  curItem.status = 'current';
  const isLast = curIdx === list.length - 1;
  const overdueDays = isLast ? 0 : Math.max(0, diffDays(curItem.plannedEnd, today));
  // Ett försenat byte flyttar resten av schemat till idag.
  curItem.end = isLast ? curItem.plannedEnd : maxDate(curItem.plannedEnd, today);

  let start = curItem.end;
  for (let i = curIdx + 1; i < list.length; i++) {
    const it = list[i];
    it.start = start;
    it.end = addDays(start, lengthOf(i));
    it.status = 'upcoming';
    start = it.end;
  }

  const dayOf = diffDays(curItem.start, today) + 1;
  const curLength = lengthOf(curIdx);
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

export function keepLonger(state, idx, days) {
  const interval = flatten(state.phases)[idx].interval;
  const extra = { ...(state.extra || {}) };
  // En skena varar alltid minst en dag.
  extra[idx] = Math.max(1 - interval, (extra[idx] || 0) + days);
  return { ...state, extra };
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
  const cur = sched.current;
  const wanted = diffDays(cur.start, date);
  const extra = { ...(state.extra || {}) };
  extra[cur.idx] = wanted - cur.interval;
  return { ...state, extra };
}
