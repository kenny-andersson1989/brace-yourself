// Datum hanteras som lokala strängar 'ÅÅÅÅ-MM-DD' så att tidszoner aldrig flyttar en dag.

const pad = (n) => String(n).padStart(2, '0');

export const toDateStr = (d) => `${String(d.getFullYear()).padStart(4, '0')}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const todayStr = (now = new Date()) => toDateStr(now);

export function parseDate(s) {
  const [y, m, d] = s.split('-').map(Number);
  const date = new Date(0);
  date.setHours(0, 0, 0, 0);
  date.setFullYear(y, m - 1, d);
  return date;
}

export function validDay(date) {
  return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
}

export function validLocalTime(date, time) {
  return validDay(date) && /^([01]\d|2[0-3]):[0-5]\d$/.test(time) &&
    toDateStr(at(date, time)) === date && fmtTime(at(date, time)) === time;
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

import { getLang } from './i18n.js';

const NAMES = {
  sv: {
    days: ['sön', 'mån', 'tis', 'ons', 'tors', 'fre', 'lör'],
    daysLong: ['söndag', 'måndag', 'tisdag', 'onsdag', 'torsdag', 'fredag', 'lördag'],
    months: ['jan', 'feb', 'mars', 'apr', 'maj', 'juni', 'juli', 'aug', 'sep', 'okt', 'nov', 'dec'],
    monthsLong: ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'],
  },
  en: {
    days: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    daysLong: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    monthsLong: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  },
};
const N = () => NAMES[getLang()] || NAMES.sv;

// Svenska: "tis 22 dec". Engelska: "Tue 22 Dec" (brittisk ordning, utan komma).
export const fmtShort = (s) => { const d = parseDate(s); return `${d.getDate()} ${N().months[d.getMonth()]}`; };
export const fmtDay = (s) => { const d = parseDate(s); return `${N().days[d.getDay()]} ${d.getDate()} ${N().months[d.getMonth()]}`; };
export const fmtLong = (s) => { const d = parseDate(s); return `${N().daysLong[d.getDay()]} ${d.getDate()} ${N().monthsLong[d.getMonth()]}`; };
export const fmtMonthDay = (s) => { const d = parseDate(s); return `${d.getDate()} ${N().monthsLong[d.getMonth()]}`; };
export const fmtFull = (s) => `${fmtMonthDay(s)} ${parseDate(s).getFullYear()}`;
export const weekday = (s) => N().days[parseDate(s).getDay()];
export const monthName = (m) => { const n = N().monthsLong[m]; return n[0].toUpperCase() + n.slice(1); };
export const weekdayNames = () => N().days.map((d) => d[0].toUpperCase() + d.slice(1));

// "idag", "imorgon", "om 3 dagar", "igår", "för 2 dagar sedan"
export function relDays(n) {
  const en = getLang() === 'en';
  if (n === 0) return en ? 'today' : 'idag';
  if (n === 1) return en ? 'tomorrow' : 'imorgon';
  if (n === -1) return en ? 'yesterday' : 'igår';
  if (n > 1) return en ? `in ${n} days` : `om ${n} dagar`;
  return en ? `${-n} days ago` : `för ${-n} dagar sedan`;
}

export function fmtDuration(ms, { short = false } = {}) {
  const totalMin = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  // Kort form: alltid timmar och minuter, så att en längd aldrig ser ut som ett klockslag.
  const hr = getLang() === 'en' ? 'h' : 't';
  if (short) return h ? `${h} ${hr} ${pad(m)} min` : `${m} min`;
  if (h === 0) return `${m} min`;
  return m ? `${h} ${hr} ${m} min` : `${h} ${hr}`;
}

export const fmtTime = (ms) => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
