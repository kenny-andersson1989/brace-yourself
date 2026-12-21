import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plan } from '../www/js/notify.js';
import { applyEvents } from '../www/js/device.js';
import { defaults, setup } from '../www/js/store.js';
import { todayStr, addDays } from '../www/js/dates.js';

const base = () => setup(defaults(), { total: 20, interval: 10, current: 3, startedOn: addDays(todayStr(), -4), wearGoal: 22, changeTime: '20:00' });

test('skenan ute: påminnelse var 30:e minut tills den sitter i igen', () => {
  const now = new Date();
  const st = applyEvents(base(), [{ t: 'out', at: now.getTime() - 5 * 60000 }]).state;
  const out = plan(st, now).filter((n) => n.kind === 'out');
  assert.equal(out.length, 24);
  assert.equal(out[1].at - out[0].at, 30 * 60000);
  assert.match(out[0].title, /30 min/);
  assert.match(out[1].title, /1 t$/);
});

test('ingen ute-påminnelse när skenan sitter i, och egen tid mellan påminnelserna', () => {
  const now = new Date();
  assert.equal(plan(base(), now).filter((n) => n.kind === 'out').length, 0);
  const st = applyEvents(base(), [{ t: 'out', at: now.getTime() - 60000 }]).state;
  st.settings.outMinutes = 60;
  const out = plan(st, now).filter((n) => n.kind === 'out');
  assert.equal(out.length, 12);
  assert.equal(out[1].at - out[0].at, 60 * 60000);
});

test('rengöring morgon och kväll på de valda tiderna', () => {
  const st = base();
  st.settings.cleanTimes = ['06:45', '22:15'];
  const c = plan(st, new Date()).filter((n) => n.kind === 'clean');
  assert.ok(c.length >= 18);
  const times = new Set(c.map((n) => n.at.toTimeString().slice(0, 5)));
  assert.deepEqual([...times].sort(), ['06:45', '22:15']);
});

test('äter: påminnelserna väntar till måltiden är slut', () => {
  const now = new Date();
  const st = applyEvents(base(), [{ t: 'out', at: now.getTime() - 5 * 60000 }]).state;
  st.eatingUntil = now.getTime() + 40 * 60000;
  const out = plan(st, now).filter((n) => n.kind === 'out');
  assert.ok(Math.abs(out[0].at - st.eatingUntil) < 60000);
});

test('beställ nya skenor när tre är kvar', () => {
  const st = setup(defaults(), { total: 6, interval: 10, current: 1, startedOn: todayStr(), wearGoal: 22, changeTime: '20:00' });
  const r = plan(st, new Date()).filter((n) => n.kind === 'reorder');
  assert.equal(r.length, 1);
  assert.equal(r[0].at.toDateString(), new Date(addDays(todayStr(), 20) + 'T10:00').toDateString());
});
