import test from 'node:test';
import assert from 'node:assert/strict';
import {supplyStatus} from '../www/js/supply.js';
import {setup,defaults,fromSaved} from '../www/js/store.js';
import {schedule,changeTo} from '../www/js/schedule.js';
test('hemmamarkeringar följer aktuell skena och sparat lager',()=>{
 let st=setup(defaults(),{total:22,current:7,startedOn:'2027-01-01',interval:10,wearGoal:22});
 const status=()=>supplyStatus(st,schedule(st,'2027-01-01'));
 assert.equal(status(),null);
 st.supply={last:12,updatedAt:123};
 assert.equal(status().left,5);
 assert.deepEqual(Array.from({length:22},(_,i)=>i).filter(status().has),[6,7,8,9,10,11]);
 st=fromSaved(JSON.parse(JSON.stringify(st)));assert.equal(st.supply.last,12);
 st=changeTo(st,8,'2027-01-01');assert.equal(status().first,9);assert.equal(status().left,3);
 st=changeTo(st,12,'2027-01-01');assert.equal(status().left,0);assert.equal(status().has(12),false);
});
