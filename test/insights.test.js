import test from 'node:test';
import assert from 'node:assert/strict';
import { insights } from '../www/js/insights.js';
import { returnBy } from '../www/js/routine.js';
import { takeOut, putIn } from '../www/js/wear.js';
import { fromSaved } from '../www/js/store.js';

const at=(day,h=0,m=0)=>new Date(2026,0,day,h,m).getTime();
const state=()=>fromSaved({wearSince:at(1),settings:{wearGoal:22}});

test('återinsättning räknar både avslutade och pågående pauser',()=>{
  let st=putIn(takeOut(state(),at(2,8)),at(2,8,30));
  st=takeOut(st,at(2,12));
  assert.equal(returnBy(st,at(2,12,15)),at(2,13,30));
  assert.equal(returnBy(st,at(2,13,30)),null);
  assert.equal(returnBy(st,at(3,1)),at(3,2));
});

test('en sen spårningsstart ger ingen omöjlig sluttid',()=>{
  const st={...state(),wearSince:at(1,9)};
  assert.equal(returnBy(st,at(1,10)),null);
  assert.equal(returnBy(st,at(2,23)),at(3));
});

test('insikter jämför kompletta perioder och räknar paustimme',()=>{
  const st=putIn(takeOut(state(),at(12,9)),at(12,12,30));
  const a=insights(st,7,at(15,10));
  assert.equal(a.total,7);
  assert.equal(a.met,6);
  assert.equal(a.peak,9);
  assert.equal(a.delta,-1800000);
  assert.equal(a.best.start,'2026-01-01');
  assert.equal(a.hours,342);
  assert.equal(a.bars.length,7);
});

test('första deldagen och idag ingår bara i total bärtid',()=>{
  const a=insights({...state(),wearSince:at(1,12)},30,at(2,6));
  assert.equal(a.avg,null);
  assert.equal(a.delta,null);
  assert.equal(a.hours,18);
  assert.equal(a.peak,null);
  assert.equal(a.best,null);
});

test('lång historik grupperas utan att sista hela dagen tappas',()=>{
  const a=insights(state(),0,at(365));
  assert.ok(a.bars.length<=10);
  assert.equal(a.bars.at(-1).to,'2026-12-30');
  assert.equal(a.total,364);
});
