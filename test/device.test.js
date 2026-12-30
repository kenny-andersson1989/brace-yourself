import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyEvents, payload, calendarEvents, appointmentEvent } from '../www/js/device.js';
import { defaults, setup } from '../www/js/store.js';
import { todayStr, addDays } from '../www/js/dates.js';

const base = () => setup(defaults(), { total: 20, interval: 10, current: 3, startedOn: addDays(todayStr(), -4), wearGoal: 22, changeTime: '20:00' });

test('Watch räknar från spårningsstart, fryser under paus och följer temat', () => {
  const st = base(), hour = 3600000;
  const zero = +new Date().setHours(0,0,0,0);
  st.wearSince = zero + hour;
  st.settings.theme = 'lavender';
  st.out = [{s:zero+2*hour,e:zero+3*hour},{s:zero+5*hour,e:null}];
  const p = payload(st,zero+6*hour);
  assert.equal(p.out-p.watch.origin,3*hour);
  assert.equal(p.watch.theme,'lavender');
  assert.equal(p.watch.goal,22);
  assert.deepEqual(p.watch.week,Array(7).fill(-1));
  assert.deepEqual(payload(st,zero+7*hour).watch,p.watch);
  assert.equal(payload({...st,retainer:{time:'21:00'}},zero+7*hour).watch,null);
});

test('Watch delar en paus vid midnatt och skickar endast sju avslutade dygn', () => {
  const st = base(), zero = +new Date().setHours(0,0,0,0);
  st.wearSince = zero - 10*86400000;
  st.out = [{s:zero-600000,e:zero+300000}];
  const w = payload(st,zero+3600000).watch;
  assert.equal(w.origin,zero+300000);
  assert.equal(w.week.length,7);
  assert.equal(w.week[6],zero - +new Date().setHours(-24,0,0,0) - 600000);
});

test('händelser från widget och Siri läggs in i ordning', () => {
  const t = Date.now() - 3600000;
  const { state, tab } = applyEvents(base(), [{ t: 'out', at: t }, { t: 'in', at: t + 20 * 60000 }, { t: 'tab', v: 'foton' }]);
  assert.equal(state.out.length, 1);
  assert.equal(state.out[0].e - state.out[0].s, 20 * 60000);
  assert.equal(tab, 'foton');
});

test('dubbla ut-händelser ger bara en tid ute', () => {
  const t = Date.now() - 600000;
  const { state } = applyEvents(base(), [{ t: 'out', at: t }, { t: 'out', at: t + 1000 }]);
  assert.equal(state.out.length, 1);
  assert.equal(state.out[0].e, null);
});

test('widgetens data visar skena, nästa byte och om skenan är ute', () => {
  const st = applyEvents(base(), [{ t: 'out', at: Date.now() - 60000 }]).state;
  const p = payload(st);
  assert.equal(p.idx, 3);
  assert.equal(p.total, 20);
  assert.equal(p.next, addDays(todayStr(), 6));
  assert.ok(p.out);
  assert.equal(p.until,p.out + st.settings.pauseMinutes * 60000);
  assert.equal(p.pauseFollowups,0);
  st.settings.remind.outTooLong = true;
  st.settings.pauseFollowups = 2;
  assert.equal(payload(st).pauseFollowups,2);
  assert.equal(p.inSince, null);
  assert.equal(payload(defaults()), null);
});

test('kalendern får kommande byten och besök, inga gamla', () => {
  const st = { ...base(), appointments: [{ id: 'a', date: addDays(todayStr(), 3), time: '14:00', title: 'Kontroll' }, { id: 'b', date: addDays(todayStr(), -3), time: '', title: 'Gammal' }] };
  const ev = calendarEvents(st);
  assert.equal(ev.filter((e) => e.id.startsWith('byte-')).length, 17);
  assert.equal(ev[0].title, 'Byt till skena 4');
  assert.ok(ev.some((e) => e.title === 'Kontroll'));
  assert.ok(!ev.some((e) => e.title === 'Gammal'));
  assert.ok(ev.some((e) => e.id === 'klar'));
});

test('enskild kalenderexport och synk använder samma klinikuppgifter även för äldre besök utan adress', () => {
  const visit = { id: 'v', date: addDays(todayStr(), 1), time: '14:00', note: 'Hämta skenor' };
  assert.equal(appointmentEvent(visit).notes, visit.note);
  assert.equal(appointmentEvent(visit).location, '');
  Object.assign(visit, { dentist: 'Anna Lind', clinic: 'Tandvård', phone: '01234', address: 'Ågatan 1, Lund' });
  const event = appointmentEvent(visit);
  assert.equal(event.location, visit.address);
  assert.equal(event.notes, 'Anna Lind\nTandvård\n01234\nHämta skenor');
  assert.deepEqual(calendarEvents({ ...base(), appointments: [visit] }).find(e => e.id === 'besok-v'), event);
});


test('köade åtgärder har beständig identitet och spelas inte upp igen', () => {
  const state = base();
  const now = Date.now();
  const events = [{ id: 'one', t: 'out', at: now }, { id: 'two', t: 'in', at: now + 120000 }];
  const first = applyEvents(state, events).state;
  assert.equal(first.out.length, 1);
  assert.deepEqual(first.deviceEventIds, ['one', 'two']);
  assert.equal(applyEvents(first, events).state, first);
});

test('kalendern och widgeten visar inga nya bytesdatum under behandlingspaus', () => {
  const st = { ...base(), pause: { since: todayStr() }, appointments: [{ id: 'one', date: todayStr() }] };
  assert.deepEqual(calendarEvents(st).map(event => event.id), ['besok-one']);
  assert.equal(payload(st).next, null);
  assert.equal(payload(st).treatmentPaused, true);
});
