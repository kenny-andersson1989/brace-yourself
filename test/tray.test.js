import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTray } from '../www/js/trayMesh.js';
import { trayRenderer } from '../www/js/trayRenderer.js';

for(const jaw of ['upper','lower'])test('Detaljerad modell med sju områden · '+jaw,()=>{
  const {position,normal,indices,region}=buildTray(jaw);
  assert.ok(position.every(Number.isFinite));
  assert.ok(normal.every(Number.isFinite));
  assert.equal(position.length,region.length*3);
  assert.equal(indices.length%3,0);
  assert.ok(indices.length>200000);
  assert.ok(indices.every(i=>i<region.length));
  assert.deepEqual(new Set(region),new Set([1,2,3,4,5,6,7]));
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
  assert.equal(view.pick(190,201),1);
  assert.equal(view.pick(44,72),4);
  view.draw(Math.PI,.66);
  assert.equal(view.pick(190,201),0);
  assert.equal(view.pick(190,39),1);
  const pixel=(x,y)=>4*(Math.floor(y*2.6)*canvas.width+Math.floor(x*2.6));
  const front=pixel(190,201),back=pixel(44,72);
  view.draw(0,.66,{1:{kind:'pain',level:4},4:{kind:'gap',level:5}});
  assert.equal(canvas.width,936);
  assert.ok(pixels[front]>pixels[front+2]);
  assert.ok(pixels[back+2]>pixels[back]);
  assert.equal(view.pick(316,72),7);
  view.draw(.4,.8);
  assert.equal(canvas.width,936);
  assert.equal(view.pick(361,72),0);
});
