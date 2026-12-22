import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTray } from '../www/js/trayMesh.js';
import { trayRenderer } from '../www/js/trayRenderer.js';

test('skenans detaljmodell och dragläge har giltiga ytor i fyra områden',()=>{
  const {position,normal,indices,coarse,sampled,region}=buildTray();
  assert.ok(position.every(Number.isFinite));
  assert.ok(normal.every(Number.isFinite));
  assert.equal(position.length,region.length*3);
  assert.equal(indices.length%3,0);
  assert.equal(coarse.length%3,0);
  assert.ok(indices.every(i=>i<region.length));
  const preview=new Set(sampled);
  assert.ok(coarse.every(i=>preview.has(i)));
  assert.deepEqual(new Set(region),new Set([1,2,3,4]));
});

test('träffytorna följer rotation och zoom, hålet i mitten förblir tomt',()=>{
  const canvas={
    clientWidth:360,clientHeight:240,
    getBoundingClientRect:()=>({left:0,top:0,width:360,height:240}),
    getContext:()=>({
      createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
      putImageData(){}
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
  view.draw(0,.66,true);
  assert.equal(view.pick(190,181),1);
  view.draw(0,.66,true,1.9);
  assert.equal(view.pick(190,181),0);
  assert.equal(view.pick(361,72),0);
});
