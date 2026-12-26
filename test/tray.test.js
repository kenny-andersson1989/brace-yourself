import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTray } from '../www/js/trayMesh.js';
import { trayRenderer } from '../www/js/trayRenderer.js';

for(const jaw of ['upper','lower'])test('Detaljerad modell med 14 separata tänder · '+jaw,()=>{
  const {position,normal,indices,region}=buildTray(jaw);
  assert.ok(position.every(Number.isFinite));
  assert.ok(normal.every(Number.isFinite));
  assert.equal(position.length,region.length*3);
  assert.equal(indices.length%3,0);
  assert.ok(indices.length>200000);
  assert.ok(indices.every(i=>i<region.length));
  assert.deepEqual(new Set(region),new Set(Array.from({length:14},(_,i)=>11+i)));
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
  assert.equal(view.pick(44,72),12);
  view.draw(Math.PI,.66);
  assert.equal(view.pick(190,201),0);
  assert.equal(view.pick(190,39),17);
  const pixel=(x,y)=>4*(Math.floor(y*2.6)*canvas.width+Math.floor(x*2.6));
  const front=pixel(190,201),back=pixel(44,72);
  view.draw(0,.66,{18:{kind:'pain',level:4},12:{kind:'gap',level:5}});
  assert.equal(canvas.width,936);
  assert.ok(pixels[front]>pixels[front+2]);
  assert.ok(pixels[back+2]>pixels[back]);
  assert.equal(view.pick(316,72),23);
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
