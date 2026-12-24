import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayStatus, streak, monthGrid, dayEvents } from '../www/js/calendar.js';
import { schedule } from '../www/js/schedule.js';
import { defaults, setup } from '../www/js/store.js';
import { todayStr, addDays, parseDate } from '../www/js/dates.js';

const H = 3600000;
// Spårat sedan tio dagar tillbaka, skena 3 började för fyra dagar sedan.
function base() {
  const st = setup(defaults(), { total: 20, interval: 10, current: 3, startedOn: addDays(todayStr(), -4), wearGoal: 22, changeTime: '20:00' });
  st.wearSince = parseDate(addDays(todayStr(), -10)).getTime();
  return st;
}
const outOn = (st, date, hours) => { const s = parseDate(date).getTime() + 12 * H; st.out.push({ s, e: s + hours * H }); };

test('dag med målet nått, under målet och framtida dag', () => {
  const st = base();
  outOn(st, addDays(todayStr(), -2), 1);
  outOn(st, addDays(todayStr(), -1), 3);
  assert.equal(dayStatus(st, addDays(todayStr(), -2)).status, 'met');
  assert.equal(dayStatus(st, addDays(todayStr(), -1)).status, 'missed');
  assert.equal(dayStatus(st, addDays(todayStr(), 3)).status, 'future');
  assert.equal(dayStatus(st, addDays(todayStr(), -20)).status, 'none');
});

test('dagar i rad räknas bakåt från igår och bryts av en missad dag', () => {
  const st = base();
  outOn(st, addDays(todayStr(), -4), 4); // missad
  const noon=+parseDate(todayStr())+12*H;
  assert.equal(streak(st,noon), 3);
  outOn(st, addDays(todayStr(), -1), 4);
  assert.equal(streak(st,noon), 0);
  assert.equal(streak(st,noon+11*H), 1);
});

test('månadens rutor börjar på rätt veckodag', () => {
  const g = monthGrid(2026, 11, 1); // december 2026 börjar en tisdag
  assert.equal(g.indexOf('2026-12-01'), 1);
  assert.equal(g.filter(Boolean).length, 31);
  assert.equal(monthGrid(2026, 11, 0).indexOf('2026-12-01'), 2);
});

test('bytesdagar och besök syns på rätt dag', () => {
  const st = base();
  st.appointments.push({ id: 'a', date: addDays(todayStr(), 2), time: '10:00', title: 'Kontroll' });
  const s = schedule(st, todayStr());
  assert.equal(dayEvents(st, s, addDays(todayStr(), 6)).change, 3);
  assert.equal(dayEvents(st, s, addDays(todayStr(), 2)).appts.length, 1);
  assert.equal(dayEvents(st, s, todayStr()).aligner.idx, 2);
});

test('under målet: nära eller långt under, med andel av målet', () => {
  const st = base();
  outOn(st, addDays(todayStr(), -1), 3.5); // 20,5 t: 1,5 t kvar
  outOn(st, addDays(todayStr(), -2), 6);   // 18 t: 4 t kvar
  const near = dayStatus(st, addDays(todayStr(), -1));
  const far = dayStatus(st, addDays(todayStr(), -2));
  assert.equal(near.level, 'near');
  assert.equal(far.level, 'far');
  assert.ok(far.pct > 0.8 && far.pct < 0.83);
});
