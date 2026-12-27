import test from 'node:test';
import assert from 'node:assert/strict';
import { cometPoint } from '../www/js/ringComets.js';
import { ringState, glassRing, pauseColor } from '../www/js/wearRing.js';

const minute=60000;
const wear={at:minute,worn:5*minute,goal:10*minute,start:0,finish:0,interval:30*minute};
const pause={...wear,start:minute,finish:16*minute};

test('bärtidsringen stannar vid målet',()=>{
  assert.equal(ringState(wear,minute).fraction,.5);
  assert.equal(ringState(wear,10*minute).fraction,1);
});

test('pausringen töms, markerar sista fem minuterna och byter läge vid sluttiden',()=>{
  assert.equal(ringState(pause,minute).fraction,1);
  assert.equal(ringState(pause,11*minute-1).urgent,false);
  assert.deepEqual(ringState(pause,11*minute),{mode:'break',urgent:true,fraction:1/3});
  assert.deepEqual(ringState(pause,16*minute),{mode:'expired',urgent:false,fraction:0});
  assert.equal(ringState({...pause,finish:21*minute},16*minute).fraction,.25);
});

test('äldre pauser utan sluttid har en giltig ring',()=>{
  const legacy={...pause,finish:0};
  assert.equal(ringState(legacy,16*minute).fraction,.5);
  assert.doesNotMatch(glassRing(legacy),/NaN|Infinity|undefined/);
});

test('kometerna rör sig framåt och passerar både framför och bakom glaset',()=>{
  for(const index of [0,1]){
    let previous=cometPoint(0,index);
    const crossings=new Set();
    for(let i=1;i<=600;i++){
      const point=cometPoint(i/60,index);
      const dx=point.x-110, dy=point.y-110;
      const radius=Math.hypot(dx,dy);
      assert.ok(radius>77 && radius<106);
      // Medurs i skärmens koordinatsystem.
      assert.ok((previous.x-110)*dy-(previous.y-110)*dx>0);
      if(Math.abs(radius-91.5)<1)crossings.add(point.z>0?'front':'back');
      previous=point;
    }
    assert.equal(crossings.size,2);
  }
});

test('kometerna varierar avståndet till varandra utan att krocka',()=>{
  const separations=[];
  for(let i=0;i<180;i++){
    const a=cometPoint(i/10,0),b=cometPoint(i/10,1);
    separations.push(Math.hypot(a.x-b.x,a.y-b.y));
  }
  assert.ok(Math.min(...separations)>110);
  assert.ok(Math.max(...separations)-Math.min(...separations)>20);
});

test('ljuspulsen ligger på bärtidens slutpunkt även när målet ändras',()=>{
  for(const [goal,angle] of [[10,180],[20,90],[8,225]]){
    const svg=glassRing({...wear,goal:goal*minute});
    const marker=svg.match(/<g class="ring-tip" transform="rotate\(([^ ]+) 110 110\)">([\s\S]*?)<\/g>/);
    assert.equal(Number(marker[1]),angle);
    for(const layer of ['glow','ripple','core']){
      assert.ok(marker[2].includes('class="tip-'+layer+'" cx="110" cy="18.5"'));
    }
  }
});

test('pausringen går från mint till gult och rött i båda lägena',()=>{
  for (const light of [false,true]) {
    const color=f=>pauseColor(f,light).match(/\d+/g).map(Number);
    const [mint,amber,red]=[1,.25,0].map(color);
    assert.ok(mint[1]>mint[0] && mint[1]>mint[2]);
    assert.ok(amber[0]>amber[1] && amber[1]>amber[2]);
    assert.ok(red[0]>red[1]*2);
    assert.deepEqual(color(-1),red);
    assert.deepEqual(color(.5),mint);
  }
});

test('dygnsringen följer klockan under paus och sparar tidigare pausavsnitt',async()=>{
  const {dayRingState}=await import('../www/js/wearRing.js');
  const at=(h,m=0)=>+new Date(2026,11,26,h,m);
  const clock={since:at(0),out:[[at(8),at(8,20)],[at(12,30),null]]};
  const state=dayRingState(clock,at(13));
  assert.equal(state.fraction,13/24);
  assert.equal(state.breaks.length,2);
  assert.equal(state.breaks[0].from,8/24);
  assert.equal(state.breaks[1].to,13/24);
  assert.equal(dayRingState(clock,at(14)).fraction,14/24);
  assert.equal(dayRingState(clock,at(14)).breaks[1].to,14/24);
});

test('dygnsringen klipper pauser vid midnatt och början av registreringen',async()=>{
  const {dayRingState}=await import('../www/js/wearRing.js');
  const day=+new Date(2026,11,26),H=3600000;
  const state=dayRingState({since:day-24*H,out:[[day-H,day+H],[day+2*H,day+4*H],[day+3*H,day+5*H],[day+20*H,null]]},day+12*H);
  assert.deepEqual(state.breaks,[{from:0,to:1/24},{from:2/24,to:5/24}]);
  assert.equal(state.fraction,.5);
  assert.equal(dayRingState({since:day+9*H,out:[]},day+12*H).from,9/24);
  const next=dayRingState({since:day,out:[[day+23*H,null]]},day+25*H);
  assert.deepEqual(next.breaks,[{from:0,to:1/24}]);
});

test('klockslagens position följer lokal tid även under sommartidsomställning',async()=>{
  const {clockPosition}=await import('../www/js/wearRing.js');
  const before=process.env.TZ;process.env.TZ='Europe/Stockholm';
  try{for(const month of [2,9]){
    const date=month===2?29:25;
    assert.equal(clockPosition(+new Date(2026,month,date,12),+new Date(2026,month,date)),.5);
  }}finally{if(before===undefined)delete process.env.TZ;else process.env.TZ=before;}
});
