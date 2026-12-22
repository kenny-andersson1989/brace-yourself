import test from 'node:test';
import assert from 'node:assert/strict';

test('bara den lokala förhandsvisningen kan visa alla rörelser när Minska rörelse är valt',async()=>{
  const media={matches:true};
  globalThis.matchMedia=()=>media;
  try{
    for(const [i,url] of [
      'http://localhost/index.html',
      'capacitor://localhost/index.html?preview=studio',
      'https://example.org/index.html?preview=studio',
      'http://127.0.0.1:41827/index.html?preview=studio'
    ].entries()){
      globalThis.location=new URL(url);
      const {allowsMotion}=await import('../www/js/motion.js?scenario='+i);
      assert.equal(allowsMotion(),i===3);
      media.matches=false;
      assert.equal(allowsMotion(),true);
      media.matches=true;
    }
  }finally{
    delete globalThis.location;
    delete globalThis.matchMedia;
  }
});

test('bara ändrade siffror i timern animeras och hela tiden går att läsa',async()=>{
  const {updateNumber}=await import('../www/js/motion.js');
  const changes=[];
  globalThis.document={hidden:false,createElement:()=>({
    style:{},animate(){changes.push(this.textContent);}
  })};
  const timer={
    textContent:'00:10:00',
    replaceChildren(start,span,end){this.textContent=start+span.textContent+end;}
  };
  try{
    for(const value of ['00:09:59','00:09:59','00:09:58']){
      updateNumber(timer,value);
      assert.equal(timer.textContent,value);
    }
    assert.deepEqual(changes,['09:59','8']);
    document.hidden=true;
    updateNumber(timer,'+00:00:01');
    assert.equal(timer.textContent,'+00:00:01');
    assert.equal(changes.length,2);
  }finally{
    delete globalThis.document;
  }
});
