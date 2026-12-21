import test from 'node:test';
import assert from 'node:assert/strict';
import { defaults, setup } from '../www/js/store.js';
import { startBreak, remaining, report, milestone } from '../www/js/routine.js';
import { putIn } from '../www/js/wear.js';
import { plan } from '../www/js/notify.js';
import { seal,unseal } from '../www/js/vault.js';
const date=new Date(2027,0,10,21);
const st=()=>setup({...defaults(),wearSince:+new Date(2026,11,1)},{total:20,current:3,interval:10,startedOn:'2027-01-09',wearGoal:22,changeTime:'20:00'});
test('kvällsborstning ger exakt en rengöringsnotis efter fem minuter',()=>{
  const state=startBreak(st(),'brush',+date);
  const items=plan(state,date).filter(n=>+n.at===+date+300000);
  assert.equal(items.length,1);
  assert.match(items[0].title,/Rengör skenorna/);
  assert.equal(plan(putIn(state,+date+120000),date).some(n=>n.kind==='out'),false);
});
test('snabbval behåller starttid och följer anpassad längd',()=>{
  const state=startBreak(st(),'coffee',+date);
  state.settings.breaks={lunch:28};
  const next=startBreak(state,'lunch',+date+60000);
  assert.equal(next.out.length,1);
  assert.equal(next.routine.finish,+date+29*60000);
  assert.equal(remaining(next,+date+36*60000).left,84*60000);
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
  const list=plan(startBreak(state,'brush',+date),date);
  assert.equal(list.filter(n=>+n.at===+date+300000).length,1);
  assert.ok(list.some(n=>n.kind==='clean' && n.at.getDate()===11));
});

test('egen paus över midnatt ger en påminnelse som tas bort vid tidig återkomst',()=>{
  const state=st();
  state.settings.remind.outTooLong=false;
  const now=+new Date(2027,0,10,23,50);
  for(const n of [0,-1,1.5,1441,NaN]) assert.equal(startBreak(state,'custom',now,n),state);
  const out=startBreak(state,'custom',now,37);
  const reminders=s=>plan(s,new Date(now)).filter(n=>n.kind==='out').map(n=>+n.at);
  assert.deepEqual(reminders(out),[now+37*60000]);
  assert.deepEqual(reminders(putIn(out,now+600000)),[]);
});
