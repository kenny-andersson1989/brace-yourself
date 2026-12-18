// Datum hanteras som lokala strängar 'ÅÅÅÅ-MM-DD' så att tidszoner aldrig flyttar en dag.

const pad = (n) => String(n).padStart(2, '0');

export const toDateStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const todayStr = (now = new Date()) => toDateStr(now);

export function parseDate(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(s, n) {
  const d = parseDate(s);
  d.setDate(d.getDate() + n);
  return toDateStr(d);
}

// Antal hela dagar från a till b (b - a).
export function diffDays(a, b) {
  const ms = parseDate(b) - parseDate(a);
  return Math.round(ms / 86400000);
}

export const maxDate = (a, b) => (a > b ? a : b);

// Ett Date-objekt för en dag och en tid 'HH:MM'.
export function at(dateStr, time) {
  const d = parseDate(dateStr);
  const [h, m] = (time || '00:00').split(':').map(Number);
  d.setHours(h, m, 0, 0);
  return d;
}

const DAYS = ['sön', 'mån', 'tis', 'ons', 'tors', 'fre', 'lör'];
const DAYS_LONG = ['söndag', 'måndag', 'tisdag', 'onsdag', 'torsdag', 'fredag', 'lördag'];
const MONTHS = ['jan', 'feb', 'mars', 'apr', 'maj', 'juni', 'juli', 'aug', 'sep', 'okt', 'nov', 'dec'];
const MONTHS_LONG = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];

export const fmtShort = (s) => { const d = parseDate(s); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };
export const fmtDay = (s) => { const d = parseDate(s); return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`; };
export const fmtLong = (s) => { const d = parseDate(s); return `${DAYS_LONG[d.getDay()]} ${d.getDate()} ${MONTHS_LONG[d.getMonth()]}`; };
export const fmtFull = (s) => { const d = parseDate(s); return `${d.getDate()} ${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`; };
export const weekday = (s) => DAYS[parseDate(s).getDay()];

// "idag", "imorgon", "om 3 dagar", "igår", "för 2 dagar sedan"
export function relDays(n) {
  if (n === 0) return 'idag';
  if (n === 1) return 'imorgon';
  if (n === -1) return 'igår';
  if (n > 1) return `om ${n} dagar`;
  return `för ${-n} dagar sedan`;
}

export function fmtDuration(ms, { short = false } = {}) {
  const totalMin = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  // Kort form: alltid timmar och minuter, så att en längd aldrig ser ut som ett klockslag.
  if (short) return h ? `${h} t ${pad(m)} min` : `${m} min`;
  if (h === 0) return `${m} min`;
  return m ? `${h} t ${m} min` : `${h} t`;
}

export const fmtTime = (ms) => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
