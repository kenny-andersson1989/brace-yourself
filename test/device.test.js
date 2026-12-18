import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyEvents, payload, calendarEvents } from '../www/js/device.js';
import { defaults, setup } from '../www/js/store.js';
import { todayStr, addDays } from '../www/js/dates.js';

const base = () => setup(defaults(), { total: 20, interval: 10, current: 3, startedOn: addDays(todayStr(), -4), wearGoal: 22, changeTime: '20:00' });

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
