// Allt utom foton sparas som JSON i localStorage. Foton ligger i IndexedDB (photos.js).
// Inget lämnar telefonen.

import { validDay } from './dates.js';

const KEY = 'braceyourself.v1';
const RESTORE_KEY = KEY + '.restore';

export const ANGLES = [
  { id: 'front', label: 'Framifrån' },
  { id: 'left', label: 'Vänster' },
  { id: 'right', label: 'Höger' },
  { id: 'upper', label: 'Överkäke' },
  { id: 'lower', label: 'Underkäke' },
];

export function defaults() {
  return {
    v: 1,
    setupDone: false,
    phases: [],            // [{ id, name, count, interval }]
    changes: [],           // [{ idx, date, at, plannedDate?, note? }] faktiska byten
    plannedDates: {},      // { [idx]: datum } för planerade startdatum som styr återstående schema
    extra: {},             // { [idx]: extra dagar (+/-) }
    out: [],               // [{ s, e }] när skenan var ute
    wearSince: null,       // ms, när bärtiden började räknas
    notes: {},             // { [idx]: { sore: 1-5, fit: 'bra'|'tryck'|'glapp', text, marks: { [jaw]: { [zone]: { kind, level } } } } }
    chewies: {},           // { 'ÅÅÅÅ-MM-DD': antal }
    appointments: [],      // [{ id, date, time, title, note, dentist?, clinic?, phone?, address? }]
    supply: null,         // { last: last received aligner (1-based), updatedAt: ms }
    retainer: null,        // { since: 'ÅÅÅÅ-MM-DD', time: '21:30' }
    pause: null,           // { since: 'ÅÅÅÅ-MM-DD' } när behandlingen är pausad
    eatingUntil: null,     // ms, påminnelserna om skenan väntar tills dess
    seen: {},              // { photoGuide: true } när man sett en guide
    settings: {
      wearGoal: 22,        // timmar
      changeTime: '20:00', // när bytet görs
      changeReminder: 'atTime',
      cleanTimes: ['07:00', '21:00'],
      outMinutes: 30,
      pauseFollowups: 1,
      chewieDays: 2,
      chewieTimes: ['08:00', '13:00', '19:00'],
      reorderAt: 2,        // påminn om beställning när så här många skenor är kvar
      pauseMinutes: 15,    // förvald tid för pausrelaterade snabbval
      calendar: false,     // bytesdagar och besök i iPhonens kalender
      theme: 'green',      // green | blue | beige | lavender | red | aurora
      mode: 'auto',        // auto (som telefonen) | dark | light
      lang: 'auto',        // auto (som telefonen) | sv | en
      remind: {
        change: true,
        clean: true,       // morgon och kväll
        outTooLong: false, // valfria uppföljningar efter pausslut
        chewies: false,    // första dagarna med ny skena
        appointments: true,
        appointmentSoon: false,
        retainer: true,
        reorder: false,    // beställ nya skenor i tid
      },
    },
  };
}

function merge(base, saved) {
  const out = { ...base, ...saved };
  out.settings = { ...base.settings, ...(saved.settings || {}) };
  delete out.settings.travelZone; // Äldre profiler sparade en tidszon för ett meddelande vid resor.
  out.settings.remind = { ...base.settings.remind, ...((saved.settings || {}).remind || {}) };
  return out;
}

export const fromSaved = (saved) => merge(defaults(), saved || {});

export function loadProfile() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw === null) return { state: defaults() };
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== 'object' || Array.isArray(saved) || saved.v !== 1 || typeof saved.setupDone !== 'boolean' ||
        (saved.setupDone && (!Array.isArray(saved.phases) || !Array.isArray(saved.changes) ||
          !Array.isArray(saved.out) || !Array.isArray(saved.appointments)))) throw new Error('Invalid profile');
    const state = fromSaved(saved);
    if (state.setupDone) {
      const total = state.phases.reduce((count, phase) => count + phase.count, 0);
      if (!Number.isSafeInteger(total) || total < 1 || total > 10000) throw new Error('Invalid aligner count');
      const valid = state.changes.filter(c => c && Number.isInteger(c.idx) && c.idx >= 0 && c.idx < total && validDay(c.date));
      if (!valid.length) throw new Error('No readable change history');
      if (valid.length !== state.changes.length) {
        const accepted = new Set(valid);
        state.unreadableChanges = [...(state.unreadableChanges || []), ...state.changes.filter(change => !accepted.has(change))];
        state.changes = valid;
      }
    }
    return { state };
  } catch (e) {
    console.error('Kunde inte läsa sparad data', e);
    return { state: defaults(), error: e };
  }
}

export const load = () => loadProfile().state;

export function save(state) {
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function queueRestore(state, preserveOriginal = false) {
  const original = preserveOriginal ? localStorage.getItem(KEY) : null;
  if (original != null) localStorage.setItem(KEY + '.unreadable', original);
  const id = uid();
  localStorage.setItem(RESTORE_KEY, JSON.stringify({ id, state }));
  return id;
}

export async function finishRestore(readMarker) {
  const raw = localStorage.getItem(RESTORE_KEY);
  if (!raw) return null;
  const { id, state } = JSON.parse(raw);
  const completed = id === await readMarker();
  if (completed) save(state);
  localStorage.removeItem(RESTORE_KEY);
  return completed ? state : null;
}

export function clear() {
  localStorage.removeItem(KEY);
  localStorage.removeItem(KEY + '.unreadable');
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

// Första inställningen. current = vilken skena man har nu (1-baserat), startedOn = när den sattes i.
export function setup(state, { total, interval, current, startedOn, wearGoal, changeTime }) {
  return {
    ...state,
    setupDone: true,
    phases: [{ id: uid(), name: 'Behandling', count: total, interval }],
    changes: [{ idx: current - 1, date: startedOn, at: Date.now() }],
    plannedDates: {},
    extra: {},
    // Vi utgår från att skenan suttit i sedan midnatt. Glömd tid ute kan läggas till i Loggen.
    wearSince: state.wearSince || new Date(new Date().setHours(0, 0, 0, 0)).getTime(),
    settings: { ...state.settings, wearGoal, changeTime },
  };
}

export function validPhase(phases, { count, interval }, { legacy = false } = {}) {
  return Number.isInteger(count) && count >= 1 && count <= (legacy ? 10000 : 1000) &&
    Number.isInteger(interval) && interval >= 1 && interval <= 365 &&
    phases.reduce((total, phase) => total + phase.count, count) <= 10000;
}

export function addPhase(state, { name, count, interval }) {
  if (!validPhase(state.phases, { count, interval })) return state;
  return { ...state, phases: [...state.phases, { id: uid(), name, count, interval }] };
}
