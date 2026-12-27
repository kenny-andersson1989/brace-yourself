import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTray } from '../www/js/trayMesh.js';
import { trayRenderer } from '../www/js/trayRenderer.js';

for(const jaw of ['upper','lower'])test('Detaljerad modell med 16 separata tänder · '+jaw,()=>{
  const {position,normal,indices,region}=buildTray(jaw);
  assert.ok(position.every(Number.isFinite));
  assert.ok(normal.every(Number.isFinite));
  assert.equal(position.length,region.length*3);
  assert.equal(indices.length%3,0);
  assert.ok(indices.length>200000);
  assert.ok(indices.every(i=>i<region.length));
  assert.deepEqual(new Set(region),new Set(Array.from({length:16},(_,i)=>10+i)));
});

test('träffytorna följer rotation i full upplösning, hålet i mitten förblir tomt',()=>{
  let pixels;
  const canvas={
    clientWidth:360,clientHeight:240,
    getBoundingClientRect:()=>({left:0,top:0,width:360,height:240}),
    getContext:()=>({
      createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
      putImageData(image){pixels=image.data;}
    })
  };
  const view=trayRenderer(canvas);
  view.draw(0,.66);
  assert.equal(view.pick(180,120),0);
  assert.equal(view.pick(190,201),18);
  assert.equal(view.pick(170,201),17);
  assert.equal(view.pick(44,72),11);
  view.draw(Math.PI,.66);
  assert.equal(view.pick(190,201),0);
  assert.equal(view.pick(190,39),17);
  const pixel=(x,y)=>4*(Math.floor(y*2.6)*canvas.width+Math.floor(x*2.6));
  const front=pixel(190,201),back=pixel(44,72);
  view.draw(0,.66,{18:{kind:'pain',level:4},11:{kind:'gap',level:5}});
  assert.equal(canvas.width,936);
  assert.ok(pixels[front]>pixels[front+2]);
  assert.ok(pixels[back+2]>pixels[back]);
  assert.equal(view.pick(316,72),24);
  view.draw(.4,.8);
  assert.equal(canvas.width,936);
  assert.equal(view.pick(361,72),0);
});

test('äldre områden bevaras och en framtand kan tas bort separat',async()=>{
  const {toothMarks,changeMark}=await import('../www/js/trayMarks.js');
  const note={marks:{upper:{1:{kind:'pain',level:3}}}};
  assert.deepEqual(Object.keys(toothMarks(note.marks.upper)),['16','17','18','19']);
  const marks=changeMark(note,'upper',17,null,3);
  assert.equal(marks.upper[17],undefined);
  assert.equal(marks.upper[18].kind,'pain');
  assert.equal(marks.upper[1],undefined);
  assert.equal(note.marks.upper[1].kind,'pain');
});


test('FDI-numren är korrekta för alla fyra kvadranter och visdomständer',async()=>{
  const {zones,toothNumber,zoneName,describe}=await import('../www/js/trayMarks.js');
  assert.deepEqual(zones.map(id=>toothNumber(id,'upper')),[18,17,16,15,14,13,12,11,21,22,23,24,25,26,27,28]);
  assert.deepEqual(zones.map(id=>toothNumber(id,'lower')),[48,47,46,45,44,43,42,41,31,32,33,34,35,36,37,38]);
  assert.equal(zoneName(17,'upper'),'Höger mittframtand · 11');
  assert.equal(zoneName(25,'lower'),'Vänster visdomstand · 38');
  assert.match(describe({jaw:'lower',id:10,kind:'pain',level:1}),/Höger visdomstand · 48/);
});

test('äldre markeringar flyttas inte till visdomständer och alla fyra kan sparas',async()=>{
  const {toothMarks,changeMark,allMarks}=await import('../www/js/trayMarks.js');
  const old={4:{kind:'pain',level:1},7:{kind:'gap',level:2},11:{kind:'rub',level:3}};
  const converted=toothMarks(old);
  assert.equal(converted[10],undefined);assert.equal(converted[25],undefined);
  assert.equal(converted[11],old[11]);assert.equal(converted[24],old[7]);
  let note={marks:{upper:converted}};
  for(const jaw of ['upper','lower'])for(const id of [10,25])note={marks:changeMark(note,jaw,id,'pressure',1)};
  assert.equal(allMarks(note).filter(m=>m.id===10||m.id===25).length,4);
  assert.equal(note.marks.upper[11],old[11]);
});

for(const jaw of ['upper','lower'])test('visdomständerna går att välja och färgmarkera · '+jaw,()=>{
 let pixels;
 const canvas={clientWidth:360,clientHeight:240,
  getBoundingClientRect:()=>({left:0,top:0,width:360,height:240}),
  getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(image){pixels=image.data;}})};
 const view=trayRenderer(canvas,jaw);
 view.draw(0,.66,{10:{kind:'pain',level:5},25:{kind:'gap',level:5}});
 const points=new Map();
 for(let y=0;y<240;y++)for(let x=0;x<360;x++){
  const id=view.pick(x,y);if(id&&!points.has(id))points.set(id,[x,y]);
 }
 assert.equal(points.size,16);
 for(const [id,channel] of [[10,0],[25,2]]){
  const [x,y]=points.get(id),i=4*(Math.floor(y*2.6)*canvas.width+Math.floor(x*2.6));
  assert.ok(pixels[i+channel]>pixels[i+(channel===0?2:0)]);
 }
});
