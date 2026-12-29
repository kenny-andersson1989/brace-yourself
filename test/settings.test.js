import test from 'node:test';
import assert from 'node:assert/strict';
import { defaults, fromSaved, setup } from '../www/js/store.js';
import { preferredPause, startBreak } from '../www/js/routine.js';
import { todayStr } from '../www/js/dates.js';

globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.document = { documentElement: { dataset: { mode:'dark' } } };
globalThis.window = {};

const { ctx } = await import('../www/js/core.js');
const { render, onSettingChange } = await import('../www/js/screens/more.js');

function treatment() {
  ctx.state = setup(defaults(), {
    total:20, current:2, interval:7, startedOn:todayStr(), wearGoal:22, changeTime:'20:00'
  });
  return ctx.state;
}

test('Inställningar visar varje val en gång och håller återställning sist', () => {
  treatment();
  const html = render();
  assert.deepEqual([...html.matchAll(/<section class="card preferences" aria-labelledby="([^"]+)"/g)].map(m=>m[1]),
    ['wear-settings','reminders','reports','appearance','data-settings']);
  assert.equal(html.match(/data-act="backup"/g)?.length,1);
  assert.doesNotMatch(html,/data-break=|pref-breaks|Fika|Middag|Tandborstning/);
  assert.equal(html.match(/data-clean="/g)?.length,2);
  assert.doesNotMatch(html,/data-act="(timings|travel|chewie|setting-step)"|data-calendar|data-act="iphone-tips"/);
  assert.ok(html.indexOf('data-act="reset"') > html.indexOf('data-restore'));
});

test('en tidigare tidszon tas bort när en profil läses in och saknar reglage', () => {
  const st = treatment();
  st.settings.travelZone = 'Europe/Stockholm';
  ctx.state = fromSaved(st);
  assert.equal(Object.hasOwn(ctx.state.settings, 'travelZone'), false);
  assert.doesNotMatch(render(), /travelZone|s-zone|tidszon/i);
});

test('iPhone visar appikonen under utseende och låset vid säkerhetskopian', () => {
  treatment();
  window.Capacitor = {isNativePlatform:()=>true};
  try {
    const html = render();
    assert.match(html,/aria-labelledby="appearance"[^]*?data-act="choose-icon"[^]*?aria-labelledby="phone-settings"/);
    assert.match(html,/data-calendar[^]*?data-act="iphone-tips"[^]*?aria-labelledby="data-settings"[^]*?data-act="app-lock"[^]*?data-act="backup"/);
  } finally { delete window.Capacitor; }
});

test('retainerfasen behåller besöken och visar bara aktuella påminnelser', () => {
  const st = treatment();
  st.retainer = { since:todayStr(), time:'21:30' };
  const html = render();
  assert.deepEqual([...html.matchAll(/data-remind="([^"]+)"/g)].map(m=>m[1]),['retainer','appointments','appointmentSoon']);
  assert.match(html,/data-retainer value="21:30"/);
  assert.doesNotMatch(html,/data-break=|data-setting="wearGoal"|data-setting="weeklyReport"/);
  assert.match(html,/data-act="report"/);
});

test('paushjulet minns senaste tiden oberoende av påminnelseintervall och gamla snabbval', () => {
  const st = treatment();
  st.settings.breaks={lunch:15};
  st.settings.outMinutes=10;
  assert.equal(preferredPause(st.settings),15);
  const started=startBreak(st,37);
  assert.equal(preferredPause(fromSaved(started).settings),37);
  assert.equal(started.settings.outMinutes,10);
});

test('påminnelseintervall är tal och tidigare val finns kvar när reglagen slås av och på', () => {
  treatment();
  for (const [setting,value] of [['wearGoal',21],['outMinutes',45],['chewieDays',4],['reorderAt',5]]) {
    onSettingChange({ dataset:{setting},type:'select-one',value:String(value) });
    assert.equal(ctx.state.settings[setting],value);
  }
  onSettingChange({dataset:{clean:'0'},type:'time',value:'08:15'});
  for(const remind of ['clean','outTooLong'])onSettingChange({dataset:{remind},checked:false});
  assert.doesNotMatch(render(),/data-clean=|data-setting="outMinutes"/);
  for(const remind of ['clean','outTooLong'])onSettingChange({dataset:{remind},checked:true});
  assert.match(render(),/data-clean="0" value="08:15"/);
  assert.equal(ctx.state.settings.outMinutes,45);
  onSettingChange({ dataset:{setting:'changeReminder'},type:'select-one',value:'eveningBefore' });
  assert.equal(ctx.state.settings.changeReminder,'eveningBefore');
  assert.match(render(),/value="eveningBefore" selected/);
});

test('rengöringstips är tillgängliga även utan påminnelser', () => {
  const st = treatment();
  for (const enabled of [true,false]) {
    st.settings.remind.clean = enabled;
    const html = render();
    assert.match(html, /<button [^>]*data-act="clean-tips" aria-label="Rengöringstips"/);
    assert.equal(html.includes('class="pref-times"'), enabled);
  }
});

test('bärtidsmålet har ett eget menyval utan klickbar text på raden', () => {
  treatment();
  const html = render();
  assert.match(html, /<select [^>]*aria-label="Mål per dag, timmar"[^>]*id="s-wearGoal"/);
  assert.doesNotMatch(html, /<label for="s-wearGoal"/);
});

test('kvällsrengöring har ny standardtid och sparade tider behålls', () => {
  assert.deepEqual(treatment().settings.cleanTimes, ['07:00','21:00']);
  assert.match(render(), /data-clean="1" value="21:00"/);
  const old = ['07:15','21:30'];
  assert.deepEqual(fromSaved({settings:{cleanTimes:old}}).settings.cleanTimes, old);
});
