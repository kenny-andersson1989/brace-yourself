// Allt utom foton sparas som JSON i localStorage. Foton ligger i IndexedDB (photos.js).
// Inget lämnar telefonen.

const KEY = 'braceyourself.v1';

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

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    return fromSaved(JSON.parse(raw));
  } catch (e) {
    console.error('Kunde inte läsa sparad data', e);
    return defaults();
  }
}

export function save(state) {
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function clear() {
  localStorage.removeItem(KEY);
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

export function addPhase(state, { name, count, interval }) {
  return { ...state, phases: [...state.phases, { id: uid(), name, count, interval }] };
}
