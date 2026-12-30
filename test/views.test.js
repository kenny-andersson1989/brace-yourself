import test from 'node:test';
import assert from 'node:assert/strict';
import { defaults, setup } from '../www/js/store.js';
import { todayStr, addDays, fmtDay } from '../www/js/dates.js';
import { setLang } from '../www/js/i18n.js';

globalThis.localStorage = { getItem: () => null };
const { ctx } = await import('../www/js/core.js');
const today = await import('../www/js/screens/today.js');
const calendar = await import('../www/js/screens/plan.js');
const { icon } = await import('../www/js/ui.js');
const journey = await import('../www/js/screens/log.js');
const photos = await import('../www/js/screens/photosView.js');

function treatment() {
  ctx.state = setup(defaults(), {
    total: 70, current: 33, startedOn: todayStr(), interval: 7, wearGoal: 22, changeTime: '20:00'
  });
}

test('Överblick öppnar tidslinjen via ringen och Min resa saknar veckokort även med gamla sparade snabbval', () => {
  treatment();
  ctx.state.settings.shortcuts = ['routines','journal'];
  const html = today.render();
  assert.match(html,/class="dial-link" data-act="timeline"/);
  assert.doesNotMatch(html,/week-day|pause-options|correct-return/);
  assert.doesNotMatch(journey.render(),/week-strip|Senaste veckan/);
  assert.doesNotMatch(html,/day-strip|Överblick<\/h1>|<h2>Kommande|stroke-dasharray="1 9/);
  assert.match(html,/class="dial-link"[^]*class="dial-budget"[^]*data-act="take-out"/);
  assert.match(html,/Skena 33<\/h1>/);
  assert.doesNotMatch(html,/Skena 33 \/ 70/);
  assert.doesNotMatch(html,/data-act="appt-edit"/);
  assert.doesNotMatch(html, /data-act="(?:routines|journal|journey|shortcuts)"/);
});

test('en lång behandling visar aktuell grupp och en separat kalender', () => {
  treatment();
  const html = journey.render();
  assert.equal(html.match(/aria-label="Skena \d+"/g)?.length, 24);
  assert.match(html, /aria-current="step" aria-label="Skena 33"/);
  assert.match(html, /clear-aligner.png/);
  const month = calendar.render();
  assert.match(month, /<h1><button class="plain" data-act="year"/);
  assert.doesNotMatch(month, /calendar-preview|data-act="agenda"/);
  assert.doesNotMatch(html, /class="top-bar"/);
  assert.doesNotMatch(html, /data-act="history"|>Anteckna/);
  assert.doesNotMatch(month, /data-act="journey"|clear-aligner.png/);
});

test('fotofliken erbjuder bara frontfoto och har kvar galleriet', () => {
  treatment();
  const html = photos.render();
  assert.match(html, /data-act="capture"/);
  assert.match(html, /data-act="gallery"/);
  assert.doesNotMatch(html, /data-act="angle"|angle-select|data-count|>Foton<\/h1>/);
});

test('Kommande visar bara närmaste besöket, även i retainerfasen',()=>{
  treatment();
  const date=addDays(todayStr(),1);
  ctx.state.appointments=[
    {id:'late',date,time:'14:30'},
    {id:'old',date:addDays(date,-2)},
    {id:'first',date,time:'09:15',title:'Kontroll & foto'}
  ];
  const html=today.render();
  assert.match(html,/Kommande/);
  assert.match(html,/Kontroll &amp; foto/);
  assert.match(html,/09:15/);
  assert.doesNotMatch(html,/data-id="(late|old)"/);
  assert.ok(html.indexOf('aligner-change')<html.indexOf('Kontroll'));
  assert.match(html,/data-act="prepare" data-id="first"/);
  assert.ok(html.includes(icon('calendar',18)));
  ctx.state.retainer={since:todayStr(),time:'21:00'};
  assert.match(today.render(),/09:15/);
  ctx.state.appointments=[{id:'later',date:addDays(date,1),time:'13:00'}];
  assert.match(today.render(),/data-act="appt-edit" data-id="later"/);
});

test('Min resa markerar anteckningar på rätt skena och anpassar antalet rader',()=>{
  treatment();
  ctx.state.notes[31]={text:'Kontroll'};
  globalThis.matchMedia=()=>({matches:true});
  try {
    const html=journey.render();
    assert.equal(html.match(/data-act="journal"/g).length,12);
    assert.match(html,/data-i="31"[^>]+>32<i class="note-dot"/);
    assert.equal(html.match(/note-dot/g).length,1);
  } finally {delete globalThis.matchMedia;}
});

test('kalendern visar tanden och skennumret även när bytesdagen har ett besök', () => {
  treatment();
  ctx.state.appointments = [{id:'one',date:todayStr(),time:'14:30'}];
  const html = calendar.render();
  assert.ok(html.includes(icon('tooth', 15, 2) + '<b class="tray-number">33</b><span class="visit-icon">'+icon('dentist',16)+'</span>'));
  assert.match(html,/Byte till skena 33, Tandläkarbesök/);
});

test('besök finns på datumet utan separat månadsagenda',()=>{
  treatment();
  ctx.state.appointments=[{id:'one',date:todayStr(),title:'Kontroll',time:'13:00'}];
  const html=calendar.render();
  assert.match(html,/data-act="cal-day"[^>]+Tandläkarbesök/);
  assert.match(html,/class="visit-icon"/);
  assert.doesNotMatch(html,/Månadens agenda|agenda-row/);
});

test('behandlingsplanen finns i Min resa och besöket har egen förberedelse',()=>{
  treatment();
  ctx.state.appointments=[{id:'one',date:addDays(todayStr(),1),time:'15:45'}];
  ctx.state.notes[3]={fit:'glapp',sore:4,text:'Fråga <om>'};
  ctx.state.questions='Kan jag byta?';
  assert.match(journey.render(),/data-act="plan-options"/);
  assert.doesNotMatch(calendar.render(),/data-act="(?:plan-options|questions)"/);
  assert.match(journey.render(),/data-act="plan-options"[\s\S]*data-act="questions"/);
  assert.doesNotMatch(journey.render(),/tray-modal|tray-expand/);
  assert.match(today.render(),/data-act="prepare"/);
  const summary=calendar.visitSummary('one');
  for(const key of ['Glappar','4\/5','Fråga &lt;om&gt;','Kan jag byta?','15:45'])assert.ok(summary.includes(key));
});

test('Svep i kalendern byter en månad i taget och ignorerar korta rörelser',()=>{
  treatment();
  const original=globalThis.document, handlers={};
  const cal={
    addEventListener(name,fn){ handlers[name]=fn; },
    querySelector(selector){ return selector.includes('cal-move'); }
  };
  globalThis.document={getElementById:()=>cal,querySelector:()=>null};
  const swipe=(x,y)=>{
    handlers.touchstart({touches:[{clientX:150,clientY:200}]});
    handlers.touchend({touches:[],changedTouches:[{clientX:150+x,clientY:200+y}]});
  };
  try {
    const first=calendar.render();
    calendar.mounted();
    swipe(2,-12);
    assert.equal(calendar.render(),first);
    swipe(2,-90);
    const next=calendar.render();
    assert.notEqual(next,first);
    swipe(0,90);
    assert.equal(calendar.render(),first);
    swipe(-90,0);
    assert.equal(calendar.render(),next);
    swipe(90,0);
    assert.equal(calendar.render(),first);
  } finally { globalThis.document=original; }
});

test('Vald skena visar sina egna markeringar och byter till käken med besvär',async()=>{
  const {actions}=await import('../www/js/core.js');
  const {changeMark,allMarks}=await import('../www/js/trayMarks.js');
  treatment();
  const notes=ctx.state.notes;
  notes[0]={text:'Tidigare anteckning',marks:changeMark(null,'upper',17,'pain',3)};
  notes[1]={marks:changeMark(null,'lower',24,'gap',2)};
  const original=ctx.sched.curIdx;
  try {
    actions.journal({i:'0'});
    assert.match(journey.render(),/data-kind="pain"/);
    actions.journal({i:'1'});
    assert.match(journey.render(),/data-jaw="lower" aria-pressed="true"/);
    assert.match(journey.render(),/data-kind="gap"/);
    assert.doesNotMatch(journey.render(),/data-kind="pain"/);
    assert.match(calendar.visitSummary(),/Underkäke · Vänster andra kindtanden · 37 · Glapp 2\/5/);
    actions['tray-jaw']({jaw:'upper'});
    assert.doesNotMatch(journey.render(),/data-kind="gap"/);
    assert.equal(ctx.sched.curIdx,original);
    notes[0].marks=changeMark(notes[0],'lower',17,'rub',4);
    notes[0].marks=changeMark(notes[0],'upper',17,null);
    assert.deepEqual(allMarks(notes[0]),[{jaw:'lower',id:17,kind:'rub',level:4}]);
    assert.equal(notes[0].text,'Tidigare anteckning');
    assert.equal(allMarks(notes[1])[0].kind,'gap');
  } finally {journey.leave();}
});


test('Min resa visar nästa faktiska byte och datum för en annan vald skena utan att ändra aktuell skena', async()=>{
  const {actions}=await import('../www/js/core.js');
  treatment();
  journey.leave();
  try {
    const initial=journey.render();
    assert.match(initial,/Nästa byte/);
    assert.doesNotMatch(initial,/Nu · Skena 33 av 70|journey-end/);
    actions.journal({i:'34'});
    const future=journey.render();
    assert.match(future,/Planerat bytesdatum/);
    assert.match(future,/data-act="edit-tray-dates" data-i="34"/);
    assert.match(future,/journey-context">[0-9]+ dagar kvar av behandlingen/);
    assert.equal(ctx.sched.curIdx,32);
    actions.journal({i:'31'});
    assert.match(journey.render(),/Datum för vald skena saknas/);
    ctx.state.pause={since:todayStr()};
    actions.journal({i:'34'});
    assert.match(journey.render(),/Nästa byte pausat/);
    assert.match(journey.render(),/Nästa byte pausat/);
  } finally {journey.leave();}
});

test('Min resa animerar endast den tryckta skenan, inte vid sidbläddring',async()=>{
  const {actions}=await import('../www/js/core.js');
  treatment(); journey.leave();
  const original=globalThis.document, seen=[];
  globalThis.document={querySelector(selector){return {animate(){seen.push(selector);}};}};
  try {
    actions.journal({i:'33'});
    actions['trip-date']({i:'48'});
    assert.deepEqual(seen,['.trip-grid [data-i="33"]']);
  } finally {globalThis.document=original;journey.leave();}
});

test('översikten visar en rad med nästa schemalagda byte under ringen',()=>{
  treatment();
  ctx.state.extra[32]=2;
  const html=today.render();
  assert.match(html,/Skena 33<\/h1>/);
  const date = fmtDay(addDays(todayStr(),9));
  assert.ok(html.includes(`${icon('tooth',18)}<span>Nästa byte om 9 dagar</span>`));
  assert.match(html,/class="dial-link"[^]*class="overview-events"[^]*Nästa byte[^]*data-act="take-out"/);
  assert.ok(html.includes(`<b>${date}</b>`));
  assert.match(html,/class="small soft">av 22 t<\/span>/);
  assert.doesNotMatch(html,/data-wear-pct|Mål kl|Dag 1 av 7/);
  assert.equal((html.match(/Nästa byte/g)||[]).length,1);
  assert.equal((html.match(/dial-budget/g)||[]).length,1);
  assert.doesNotMatch(html,/class="pause-link"/);
});

test('dagens byte visar ikväll före bytestiden, uppmanar därefter och öppnar bytesflödet', (test) => {
  test.mock.timers.enable({apis:['Date'], now:new Date(2026, 11, 30, 12)});
  treatment();
  ctx.state.changes[0].date=addDays(todayStr(),-7);
  setLang('en');
  try {
    const html=today.render();
    assert.match(html,/aligner-change highlight" data-act="status-options"/);
    assert.ok(html.includes(`<span>Switch to aligner 34 tonight</span>\n      <b>${fmtDay(todayStr())}</b>`));
    test.mock.timers.tick(9 * 3600000);
    assert.match(today.render(), /Time to switch to aligner 34/);
  } finally {setLang('sv');}
});

test('pausad behandling behåller åtkomsten till att fortsätta',()=>{
  treatment();
  ctx.state.pause={since:todayStr()};
  const html=today.render();
  assert.match(html,/aligner-next highlight" data-act="status-options"/);
  assert.match(html,/Pausad sedan/);
  assert.doesNotMatch(html,/Nästa byte/);
});

test('sista skenan och avslutad behandling visar behandlingsstatus',()=>{
  treatment();
  ctx.state.changes[0].idx=69;
  assert.match(today.render(),/Sista skenan till/);
  assert.doesNotMatch(today.render(),/Nästa byte/);
  ctx.state.changes[0].date=addDays(todayStr(),-7);
  assert.match(today.render(),/Starta retainerfasen/);
  assert.doesNotMatch(today.render(),/Nästa byte/);
});

test('bärtidsförenklingen behåller paustimer och sätt i-knapp',()=>{
  treatment();
  ctx.state.out=[{s:Date.now()-60000}];
  const html=today.render();
  assert.match(html,/data-elapsed/);
  assert.match(html,/Skenan är ute/);
  assert.match(html,/data-act="put-in"/);
  assert.doesNotMatch(html.split('class="pause-forecast"')[0],/data-wear-pct|Mål kl/);
});
