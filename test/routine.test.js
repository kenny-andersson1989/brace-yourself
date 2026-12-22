import test from 'node:test';
import assert from 'node:assert/strict';
import { defaults, setup } from '../www/js/store.js';
import { applyEvents, payload } from '../www/js/device.js';
import { arcMinutes, dialDelta, projectedGoal, forecast, extendBreak, startBreak, remaining, report, milestone } from '../www/js/routine.js';
import { putIn } from '../www/js/wear.js';
import { plan } from '../www/js/notify.js';
import { seal,unseal } from '../www/js/vault.js';
const date=new Date(2027,0,10,21);
const st=()=>setup({...defaults(),wearSince:+new Date(2026,11,1)},{total:20,current:3,interval:10,startedOn:'2027-01-09',wearGoal:22,changeTime:'20:00'});
function legacyNight(state){
  const out=startBreak(state,5,+date);
  out.routine={...out.routine,key:'brush',night:true};
  return out;
}
test('äldre kvällsborstning ger exakt en rengöringsnotis efter fem minuter',()=>{
  const state=legacyNight(st());
  const items=plan(state,date).filter(n=>+n.at===+date+300000);
  assert.equal(items.length,1);
  assert.match(items[0].title,/Rengör skenorna/);
  assert.equal(plan(putIn(state,+date+120000),date).some(n=>n.kind==='out'),false);
});
test('paushjulet går över hel timme i båda riktningarna och startar bara en gång',()=>{
  assert.equal(arcMinutes(60),60);
  assert.equal(arcMinutes(125),5);
  assert.equal(dialDelta(59,1),2);
  assert.equal(dialDelta(1,59),-2);
  const state=startBreak(st(),28,+date);
  assert.equal(startBreak(state,5,+date+60000),state);
  assert.equal(state.routine.finish,+date+28*60000);
  assert.equal(remaining(state,+date+36*60000).left,84*60000);
});
test('bärtidsprognosen räknar bara den återstående pausen',()=>{
  const now=+date;
  const state=startBreak(st(),30,now);
  const later=now+10*60000;
  assert.equal(projectedGoal(state,state.routine.finish,later).at,now+90*60000);
  assert.equal(projectedGoal(state,extendBreak(state,later).routine.finish,later).at,now+95*60000);
  assert.equal(projectedGoal(state,now+130*60000,later).short,10*60000);
});

test('söndagsrapport jämför hela dagar och klipper nattpauser',()=>{
  const state=st();
  state.out=[{s:+new Date(2027,0,2,23),e:+new Date(2027,0,3,2)}];
  const [a,b]=report(state,+date);
  assert.equal(a.start,'2027-01-03');
  assert.equal(a.count,7);
  assert.equal(a.longest,7200000);
  assert.equal(b.longest,3600000);
  assert.equal(milestone(.46,.51),50);
  assert.equal(milestone(.50,.51),undefined);
});
test('krypterad säkerhetskopia kan öppnas med rätt lösenord',async()=>{
  const original={name:'Översikt',photos:[]};
  const file=JSON.parse(await seal(JSON.stringify(original),'tretton tecken'));
  assert.deepEqual(await unseal(file,'tretton tecken'),original);
  await assert.rejects(unseal(file,'annat lösenord'));
});

test('första dagen har samma pausbudget som efterföljande dagar',()=>{
  const state={...st(),wearSince:+date};
  assert.equal(remaining(state,+date).left,2*3600000);
});
test('kvällsborstning ersätter närliggande ordinarie rengöringsnotis',()=>{
  const state=st();
  state.settings.cleanTimes=['07:00','21:05'];
  const list=plan(legacyNight(state),date);
  assert.equal(list.filter(n=>+n.at===+date+300000).length,1);
  assert.ok(list.some(n=>n.kind==='clean' && n.at.getDate()===11));
});

test('egen paus över midnatt ger en påminnelse som tas bort vid tidig återkomst',()=>{
  const state=st();
  state.settings.remind.outTooLong=false;
  const now=+new Date(2027,0,10,23,50);
  for(const n of [0,-1,1.5,1441,NaN]) assert.equal(startBreak(state,n,now),state);
  const out=startBreak(state,37,now);
  const reminders=s=>plan(s,new Date(now)).filter(n=>n.kind==='out').map(n=>+n.at);
  assert.deepEqual(reminders(out),[now+37*60000]);
  assert.deepEqual(reminders(putIn(out,now+600000)),[]);
});

test('förlängning behåller starttid, flyttar påminnelsen och avbryts vid återkomst',()=>{
  const now=+date;
  const state=startBreak(st(),30,now);
  const extended=extendBreak(state,now+60000);
  assert.equal(extended.out.length,1);
  assert.equal(extended.routine.start,now);
  assert.equal(payload(extended,now).until,now+35*60000);
  assert.equal(+plan(extended,date).find(n=>n.kind==='out').at,now+35*60000);
  assert.equal(extendBreak(extended,now+40*60000).routine.finish,now+45*60000);
  assert.equal(extendBreak(putIn(extended,now+60000),now+90000).routine,null);
});

test('prognosen räknar bara paustid fram till lokal midnatt',()=>{
  const now=+date, state=st();
  assert.deepEqual(forecast(state,now+30*60000,now),{over:0,left:90*60000});
  assert.deepEqual(forecast(state,now+240*60000,now),{over:60*60000,left:0});
});

test('widgetens paustid följer med till appen och rensas vid återkomst',()=>{
  const now=+date;
  const {state}=applyEvents(st(),[{t:'out',at:now,minutes:25}]);
  assert.equal(payload(state,now).until,now+25*60000);
  const back=applyEvents(state,[{t:'in',at:now+600000}]).state;
  assert.equal(payload(back,now+600000).until,null);
  assert.equal(plan(back,date).some(n=>n.kind==='out'),false);
});

test('låsskärmens förlängning flyttar enbart rätt paus och kan inte dubbleras',()=>{
  const start=+date;
  const out={t:'out',at:start,minutes:25};
  const extend={t:'extend',at:start+60000,start,until:start+30*60000};
  const {state}=applyEvents(st(),[out,extend,extend]);
  assert.equal(state.routine.finish,extend.until);
  assert.equal(state.out.length,1);
  assert.equal(+plan(state,date).find(n=>n.kind==='out').at,extend.until);
  assert.equal(payload(state).pauseMinutes,25);
  const late={...extend,at:start+33*60000,until:start+38*60000};
  assert.equal(applyEvents(state,[late]).state.routine.finish,late.until);
  const again=applyEvents(state,[{t:'in',at:start+40*60000},{...out,at:start+50*60000},extend]).state;
  assert.equal(again.routine.finish,start+75*60000);
  assert.equal(again.out.length,2);
});

test('milstolpar firas vid passagen och bara den senaste visas om flera har passerats',()=>{
  for (const mark of [25,50,75,100]) {
    assert.equal(milestone((mark-1)/100,mark/100),mark);
    assert.equal(milestone(mark/100,mark/100),undefined);
  }
  assert.equal(milestone(.21,.76),75);
  assert.equal(milestone(.7,.5),undefined);
});

test('ett gammalt snabbval startar ingen paus i retainerfasen',()=>{
  const state={...st(),retainer:{time:'21:00'}};
  const {state:after}=applyEvents(state,[{t:'out',at:+date,minutes:25}]);
  assert.equal(after,state);
});
