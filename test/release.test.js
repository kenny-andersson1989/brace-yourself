import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,setup} from '../www/js/store.js';
import {remaining,returnBy} from '../www/js/routine.js';
import {syncWidget,payload} from '../www/js/device.js';
import {shareFile,clearExports} from '../www/js/native.js';
globalThis.localStorage={getItem:()=>null};
const {validateBackup}=await import('../www/js/screens/more.js');
const state=()=>setup({...defaults(),wearSince:1},{current:1,total:20,interval:7,startedOn:'2026-03-01',wearGoal:22,changeTime:'20:00'});

test('restore rejects overlapping, reversed and unclosed earlier pauses',()=>{
  const read=out=>validateBackup({app:'braceyourself',version:1,state:{...state(),out},photos:[]});
  for(const first of [{s:0,e:100},{s:120,e:130},{s:1,e:null}]){
    assert.throws(()=>read([first,{s:90,e:110}]));
  }
  assert.equal(read([{s:1,e:90},{s:90,e:null}]).out.length,2);
});

test('local time changes agree across overview, deadline and widget',()=>{
  const old=process.env.TZ;
  try {
    process.env.TZ='Europe/Stockholm';
    for(const [date,hours] of [['2026-03-29',1],['2026-10-25',3],['2026-10-26',2]]){
      const now=+new Date(date+'T12:00:00'), st=state();
      st.out=[{s:now-600000,e:now}];
      const left=hours*3600000-600000;
      assert.equal(remaining(st,now).left,left);
      assert.equal(returnBy(st,now),now+left);
      assert.equal(payload(st,now).pauseLeft,left);
    }
  } finally {if(old==null)delete process.env.TZ;else process.env.TZ=old;}
});

test('widget retries failure, serializes writes and skips successful repeats',async t=>{
  const seen=[];
  const base=state();
  t.mock.method(console,'warn',()=>{});
  globalThis.window={Capacitor:{isNativePlatform:()=>true,Plugins:{WidgetData:{async set({json}){
    seen.push(JSON.parse(json).total);
    if(seen.length===1)throw Error('offline');
  }}}}};
  await Promise.all([syncWidget(base),syncWidget(base),syncWidget(base)]);
  assert.deepEqual(seen,[20,20]);
});

test('cancelled share clears generated file, startup only cleans known exports',async()=>{
  const filename='Brace-Yourself-rapport-2026-12-22.pdf',removed=[];
  globalThis.FileReader=class {readAsDataURL(){this.result='data:,AA==';this.onload();}};
  const Filesystem={
    async readdir(){return {files:[filename,'other.pdf','Brace-Yourself-vault-2025-01-01.json'].map(name=>({name}))};},
    async writeFile(){return {uri:'file://report'};},
    async deleteFile({path}){removed.push(path);}
  };
  const Share={async share(){await clearExports();throw Error('cancel');}};
  globalThis.window={Capacitor:{isNativePlatform:()=>true,Plugins:{Filesystem,Share}}};
  await assert.rejects(shareFile(filename,new Blob(),'test'),/cancel/);
  assert.deepEqual(removed,['Brace-Yourself-vault-2025-01-01.json',filename]);
});
