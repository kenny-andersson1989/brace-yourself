import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plan, reschedule } from '../www/js/notify.js';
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

test('påminnelsen om veckorapporten är valfri och leder till rapporten på söndagar kl. 19', () => {
  const st = base();
  const weekly = () => plan(st).filter(n => n.kind === 'weekly');
  assert.equal(weekly().length,0);
  st.settings.weeklyReport = true;
  const reminders = weekly();
  assert.ok(reminders.length > 0);
  for (const {at,tab} of reminders) {
    assert.equal(tab,'weekly');
    assert.equal(at.getDay(),0);
    assert.equal(at.getHours(),19);
    assert.equal(at.getMinutes(),0);
  }
  st.settings.weeklyReport = false;
  assert.equal(weekly().length,0);
});

test('lokal morgontid och samma pausslut efter ett tidszonsbyte', async t => {
  const zone = process.env.TZ;
  const now = Date.UTC(2026, 11, 31, 12, 0);
  t.mock.timers.enable({ apis:['Date'], now });
  let scheduled;
  const LocalNotifications = {
    checkPermissions: async () => ({ display:'granted' }),
    getPending: async () => ({ notifications:[] }),
    schedule: async ({notifications}) => { scheduled = notifications; },
  };
  globalThis.window = { Capacitor:{ isNativePlatform:()=>true, Plugins:{ LocalNotifications } } };
  try {
    process.env.TZ = 'Europe/Stockholm';
    const st = applyEvents(base(), [{t:'out', at:now, minutes:30}]).state;
    for (const tz of ['Europe/Stockholm','America/New_York']) {
      process.env.TZ = tz;
      await reschedule(st);
      const morning = scheduled.find(n => n.schedule.on?.hour === 7);
      // At 07:00 in New York the morning reminder is already due; use tomorrow.
      const day = [2027,1,1];
      assert.deepEqual(morning.schedule.on, {
        year:day[0], month:day[1], day:day[2], hour:7, minute:0, second:0,
      });
      const pause = scheduled.find(n => n.id > 9000);
      assert.equal(+pause.schedule.at, now + 30*60000);
      assert.equal(pause.schedule.on, undefined);
    }
  } finally {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
    delete globalThis.window;
  }
});

test('ett uppskjutet tillstånd stoppar även den valda pausnotisen tills påminnelser aktiveras', () => {
  const now = new Date();
  const st = applyEvents(base(), [{ t:'out', at:+now, minutes:37 }]).state;
  st.settings.deferNotifications=true;
  assert.deepEqual(plan(st,now),[]);
  st.settings.deferNotifications=false;
  assert.equal(+plan(st,now).find(n=>n.kind==='out').at, +now+37*60000);
});

test('bara själva bytesnotisen öppnar bekräftelsen för rätt skena', () => {
  const changes = plan(base()).filter(n=>n.kind==='change');
  assert.equal(changes[0].tab,'idag');
  assert.equal(changes[1].tab,'change:3');
  assert.match(changes[1].body,/foto/);
  assert.equal(changes[3].tab,'change:4');
});
