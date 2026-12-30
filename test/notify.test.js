import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plan, reschedule, reminderStatus } from '../www/js/notify.js';
import { applyEvents } from '../www/js/device.js';
import { defaults, setup } from '../www/js/store.js';
import { todayStr, addDays, at } from '../www/js/dates.js';
import { extendBreak, startBreak } from '../www/js/routine.js';
import { changeTo } from '../www/js/schedule.js';
import { putIn } from '../www/js/wear.js';

const base = () => setup(defaults(), { total: 20, interval: 10, current: 3, startedOn: addDays(todayStr(), -4), wearGoal: 22, changeTime: '20:00' });

test('en notis vid pausslut som standard, ingen efter att skenan satts i', () => {
  const now = new Date();
  const st = startBreak(base(), 15, +now);
  const out = plan(st, now).filter((n) => n.kind === 'out');
  assert.equal(out.length, 1);
  assert.equal(+out[0].at, +now + 15 * 60000);
  assert.equal(out[0].title, 'Pausen är slut');
  assert.equal(plan(putIn(st, +now + 60000), now).filter(n => n.kind === 'out').length, 0);
});

test('uppföljningarna är förankrade i pausslutet, begränsade och flyttas vid förlängning', () => {
  const now = new Date();
  const st = startBreak(base(), 15, +now);
  st.settings.remind.outTooLong = true;
  st.settings.outMinutes = 60;
  const minutes = (state, from = now) => plan(state, from).filter(n => n.kind === 'out')
    .map(n => (+n.at - +now) / 60000);
  assert.deepEqual(minutes(st), [15, 75]);
  st.settings.pauseFollowups = 2;
  assert.deepEqual(minutes(st), [15, 75, 135]);
  assert.deepEqual(minutes(st, new Date(+now + 75 * 60000)), [135]);
  assert.deepEqual(minutes(extendBreak(st, +now)), [20, 80, 140]);
});

test('rengöring morgon och kväll på de valda tiderna', () => {
  const st = base();
  st.settings.cleanTimes = ['06:45', '22:15'];
  const c = plan(st, new Date()).filter((n) => n.kind === 'clean');
  assert.equal(c.length, 2);
  assert.ok(c.every(n => n.repeats === 'daily'));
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

test('lagerpåminnelsen utgår från sista mottagna skenan och kan stängas av', () => {
  const now=new Date('2027-01-01T08:00:00');
  const st=setup(defaults(),{total:20,interval:10,current:7,startedOn:'2027-01-01',wearGoal:22,changeTime:'20:00'});
  st.settings.remind.reorder=true;
  const reminders=()=>plan(st,now).filter(n=>n.kind==='reorder');
  assert.equal(reminders().length,0);
  st.supply={last:12,updatedAt:+now};
  let r=reminders();assert.equal(r.length,1);
  assert.equal(todayStr(r[0].at),'2027-01-31'); // Starts aligner 10, with 11 and 12 remaining.
  assert.equal(r[0].tab,'logg');assert.match(r[0].body,/2/);
  st.supply.last=15;assert.equal(todayStr(reminders()[0].at),'2027-03-02');
  st.supply.last=20;assert.equal(reminders().length,0);
  st.supply.last=21;assert.equal(reminders().length,0);
  st.supply.last=12;st.settings.remind.reorder=false;assert.equal(reminders().length,0);
  st.settings.remind.reorder=true;st.pause={since:'2027-01-01'};assert.equal(reminders().length,0);
  st.pause=null;st.retainer={since:'2027-01-01',time:'21:00'};assert.equal(reminders().length,0);
});

test('lågt lager som anges sent får en påminnelse, utan att flyttas fram varje dag',()=>{
  const now=new Date('2027-01-05T12:00:00');
  const st=setup(defaults(),{total:20,interval:10,current:7,startedOn:'2027-01-01',wearGoal:22,changeTime:'20:00'});
  st.settings.remind.reorder=true;
  st.supply={last:8,updatedAt:+now};
  const r=plan(st,now).filter(n=>n.kind==='reorder');
  assert.equal(r.length,1);assert.equal(todayStr(r[0].at),'2027-01-06');
  assert.equal(plan(st,new Date('2027-01-07T12:00:00')).filter(n=>n.kind==='reorder').length,0);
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
      assert.deepEqual(morning.schedule.on, { hour:7, minute:0, second:0 });
      assert.equal(morning.repeat, true);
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

test('ett val per skenbyte, med avbokning efter registrerat byte och inga dagliga omtag', () => {
  const now = new Date(2027, 0, 5, 12);
  const st = setup(defaults(), { total:20, interval:10, current:3, startedOn:'2027-01-01', wearGoal:22, changeTime:'20:00' });
  const changes = (state = st, date = now) => plan(state, date).filter(n => n.kind === 'change');
  assert.deepEqual(changes().map(n => [n.at,n.tab]), [[at('2027-01-11','20:00'),'change:3']]);
  assert.equal(changes(st, at('2027-01-12','08:00')).length, 0);
  st.settings.changeReminder = 'eveningBefore';
  assert.deepEqual(changes().map(n => [n.at,n.tab]), [[at('2027-01-10','19:00'),'idag']]);
  assert.equal(changes(st, at('2027-01-11','08:00')).length, 0);
  const changed = changeTo(st, 3, '2027-01-10');
  assert.deepEqual(changes(changed, at('2027-01-10','18:00')).map(n => n.at), [at('2027-01-19','19:00')]);
});

test('rengöring krockar inte med pausslut eller byte och identiska tider ger en notis', () => {
  const day = '2027-01-11';
  const now = at(day,'06:30');
  const st = setup(defaults(), { total:20, interval:10, current:3, startedOn:'2027-01-01', wearGoal:22, changeTime:'20:00' });
  st.settings.cleanTimes = ['07:00','20:05'];
  const out = startBreak(st, 25, +now);
  const clean = state => plan(state,now).filter(n => n.kind === 'clean' && todayStr(n.at) === day);
  assert.deepEqual(clean(out), []);
  st.settings.cleanTimes = ['07:00','07:00'];
  assert.deepEqual(clean(st).map(n => n.at), [at(day,'07:00')]);
});

test('besöksnotisen dagen före och den valfria extra notisen följer besökstiden', () => {
  const now = at('2027-01-05','12:00');
  const st = base();
  st.appointments = [{ id:'visit', date:'2027-01-07', time:'13:00', title:'Kontroll' }];
  const visits = () => plan(st,now).filter(n => n.kind === 'appointment');
  assert.deepEqual(visits().map(n => n.at), [at('2027-01-06','18:00')]);
  st.settings.remind.appointmentSoon = true;
  assert.deepEqual(visits().map(n => n.at), [at('2027-01-06','18:00'),at('2027-01-07','11:00')]);
  st.settings.remind.appointments = false;
  assert.deepEqual(visits(), []);
});

test('tuggkuddar är valfria och påminns en gång per dag efter det registrerade bytet', () => {
  const now = at('2027-01-05','09:00');
  const st = setup(defaults(), { total:20, interval:10, current:3, startedOn:'2027-01-05', wearGoal:22, changeTime:'20:00' });
  st.changes[0].at = +now;
  const chewies = () => plan(st,now).filter(n => n.kind === 'chewies');
  assert.deepEqual(chewies(), []);
  st.settings.remind.chewies = true;
  assert.deepEqual(chewies().map(n => n.at), [at('2027-01-05','13:00'),at('2027-01-06','08:00')]);
});


test('misslyckad synk rensar inte väntande påminnelser och går att göra om', async () => {
  const calls = [];
  let fail = true;
  const LocalNotifications = {
    checkPermissions: async () => ({ display: 'granted' }),
    getPending: async () => ({ notifications: [{ id: 8 }] }),
    schedule: async ({ notifications }) => {
      calls.push(notifications.map(n => n.id));
      if (fail) throw new Error('test failure');
    },
    cancel: async ({ notifications }) => calls.push(notifications),
  };
  globalThis.window = { Capacitor: { isNativePlatform: () => true, Plugins: { LocalNotifications } } };
  try {
    await reschedule(base());
    assert.equal(reminderStatus(), 'failed');
    assert.equal(calls.length, 1);
    fail = false;
    await reschedule(base());
    assert.deepEqual(calls[0], calls[1]);
    assert.deepEqual(calls[2], [{ id: 8 }]);
    assert.equal(reminderStatus(), 'synced');
  } finally { delete globalThis.window; }
});
