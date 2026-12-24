import test from 'node:test';
import assert from 'node:assert/strict';
import { locateSmile } from '../www/js/comparison.js';

test('jämförelsen kräver kontrast och hittar ett förskjutet lutande utsnitt',()=>{
  const data=new Uint8ClampedArray(320*380*4);
  const image={width:320,height:380,data};
  assert.equal(locateSmile(image),null);
  for(let x=112;x<224;x++){
    for(let j=-9;j<=9;j++){
      const y=243+j+Math.round(.09*(x-168));
      data.fill(240,4*(320*y+x),4*(320*y+x+1));
    }
  }
  const pos=locateSmile(image);
  assert.ok(Math.abs(pos.x-168)<6);
  assert.ok(Math.abs(pos.y-243)<4);
  assert.ok(Math.abs(pos.angle-.09)<.03);
  assert.ok(pos.span>95 && pos.span<125);
});
