import test from 'node:test';
import assert from 'node:assert/strict';
import { defaults, setup } from '../www/js/store.js';
import { reschedule } from '../www/js/notify.js';
import { todayStr } from '../www/js/dates.js';

globalThis.localStorage = { getItem: () => null };
const { validateBackup } = await import('../www/js/screens/more.js');
const { ctx } = await import('../www/js/core.js');
const today = await import('../www/js/screens/today.js');
const state = () => setup(defaults(), { total:20, current:2, interval:10, startedOn:todayStr(), wearGoal:22, changeTime:'20:00' });
const backup = () => ({ app:'braceyourself', version:1, state:state(), photos:[] });

test('återställning godtar giltig kopia och stoppar ofullständigt schema', () => {
  const b = backup();
  assert.equal(validateBackup(b).phases[0].count,20);
  b.state.changes[0].date = '2026-02-31';
  assert.throws(()=>validateBackup(b));
  assert.throws(()=>validateBackup({...backup(),photos:undefined}));
  assert.throws(()=>validateBackup({...backup(),version:2}));
});

test('bilder ska vara inbäddade och ha unika id', () => {
  const b = backup();
  const p = {id:'a',idx:0,data:'data:image/jpeg;base64,AA=='};
  b.photos = [p,p];
  assert.throws(()=>validateBackup(b));
  b.photos = [{...p,data:'https://example.org/photo'}];
  assert.throws(()=>validateBackup(b));
});

test('24-timmarsmål och ny behandlingsstart ger giltig ring', () => {
  ctx.state = state();
  ctx.state.settings.wearGoal = 24;
  ctx.state.wearSince = Date.now();
  const html = today.render();
  assert.match(html,/dial-link/);
  assert.doesNotMatch(html,/NaN|Infinity/);
});

test('senaste inställningen vinner när schemaläggningar överlappar',async () => {
  const scheduled = [];
  const LN = {
    checkPermissions:async()=>({display:'granted'}),
    getPending:async()=>({notifications:[]}),
    schedule:async({notifications})=>scheduled.push(notifications[0].schedule.at.getHours())
  };
  globalThis.window={Capacitor:{isNativePlatform:()=>true, Plugins:{LocalNotifications:LN}}};
  const upload = time => {
    const s = state();
    s.retainer = {time};
    s.settings.remind.retainer = true;
    return reschedule(s);
  };
  try {
    await Promise.all([upload('18:00'),upload('19:00'),upload('21:00')]);
    assert.deepEqual(scheduled,[18,21]);
  } finally { delete globalThis.window; }
});
