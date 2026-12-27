// Run with Playwright available and www served at APP_URL (default http://127.0.0.1:3000).
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(process.env.APP_URL||'http://127.0.0.1:3000');
 await page.evaluate(async()=>{
  const {ctx,go}=await import('/js/core.js');
  const {defaults,setup}=await import('/js/store.js');
  ctx.state=setup(defaults(),{total:20,current:1,startedOn:'2026-12-26',interval:7,wearGoal:22,changeTime:'20:00'});
  ctx.state.notes[0]={sore:3,fit:'bra'};
  ctx.state.settings.lang='sv';(await import('/js/i18n.js')).setLang('sv');go('logg');
 });
 await page.locator('#view .tray-stage').press('Enter');
 await page.locator('.mark-panel .tray-ready').waitFor();
 await page.waitForTimeout(300);
 await page.evaluate(()=>{window.originalSheet=document.querySelector('.mark-panel');window.originalCanvas=originalSheet.querySelector('canvas');});
 const before=await page.locator('.mark-panel').boundingBox();
 const canvas=await page.locator('.mark-panel canvas').boundingBox();
 // Tap the two central incisors in the rendered model.
 await page.touchscreen.tap(canvas.x+canvas.width*.47,canvas.y+canvas.height*.84);
 await page.waitForTimeout(100);
 const first=await page.locator('.mark-panel select').inputValue();
 await page.locator('.mark-panel [data-kind="pain"]').click();
 await page.touchscreen.tap(canvas.x+canvas.width*.53,canvas.y+canvas.height*.84);
 await page.waitForTimeout(100);
 const second=await page.locator('.mark-panel select').inputValue();
 assert.notEqual(first,second);
 assert.equal(await page.evaluate(()=>window.originalSheet===document.querySelector('.mark-panel')&&window.originalCanvas===document.querySelector('.mark-panel canvas')),true);
 assert.deepEqual(await page.locator('.mark-panel').boundingBox(),before);
 await page.locator('.mark-panel [data-kind="pressure"]').click();
 await page.locator('.mark-panel select').selectOption(first);
 assert.equal(await page.locator('.mark-panel [data-kind="pain"]').getAttribute('aria-pressed'),'true');
 await page.locator('[data-arch="lower"]').click();
 await page.locator('.mark-panel [data-kind="rub"]').click();
 await page.locator('#tray-note-text').fill('Gemensam anteckning');
 assert.equal(await page.locator('.mark-panel [data-level],.aligner-assessment').count(),0);
 await page.locator('[data-save]').click();
 let note=await page.evaluate(async()=> (await import('/js/core.js')).ctx.state.notes[0]);
 assert.equal(note.marks.upper[first].kind,'pain');assert.equal(note.marks.upper[second].kind,'pressure');
 assert.equal(note.marks.lower[first].kind,'rub');assert.equal(note.text,'Gemensam anteckning');assert.equal(note.sore,3);assert.equal(note.fit,'bra');
 await page.locator('#view .tray-stage').press('Enter');
 await page.locator('[data-arch="upper"]').click();
 await page.locator('.mark-panel select').selectOption(first);
 await page.locator('.mark-panel [data-kind="pain"]').click();
 await page.locator('[data-save]').click();
 note=await page.evaluate(async()=> (await import('/js/core.js')).ctx.state.notes[0]);
 assert.equal(note.marks.upper[first],undefined);assert.equal(note.marks.upper[second].kind,'pressure');
 await page.locator('#view .tray-stage').press('Enter');
 await page.locator('.mark-panel .tray-ready').waitFor();
 await page.waitForTimeout(300);

 // Rotation changes the model without replacing its canvas or moving the sheet.
 const stage=page.locator('.mark-panel .tray-stage');
 const box=await stage.boundingBox();
 const pixelsBefore=await page.locator('.mark-panel canvas').evaluate(c=>c.toDataURL());
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
 await page.mouse.down();await page.mouse.move(box.x+box.width/2+60,box.y+box.height/2+12,{steps:8});await page.mouse.up();
 await page.waitForTimeout(100);
 assert.notEqual(await page.locator('.mark-panel canvas').evaluate(c=>c.toDataURL()),pixelsBefore);
 // Closing discards unsaved edits.
 await page.locator('#tray-note-text').fill('Discard this');
 await page.locator('.mark-panel [data-act="close-sheet"]').click();
 await page.locator('#view .tray-stage').press('Enter');
 assert.equal(await page.locator('#tray-note-text').inputValue(),'Gemensam anteckning');
 // Names and numbers follow the jaw; new teeth survive saving and reopening.
 for(const [jaw,numbers] of [['upper',['18','28']],['lower',['48','38']]]){
  await page.locator('[data-arch="'+jaw+'"]').click();
  assert.equal(await page.locator('.mark-panel select option').count(),16);
  for(const [i,id] of ['10','25'].entries()){
   await page.locator('.mark-panel select').selectOption(id);
   assert.ok((await page.locator('.mark-panel select option:checked').textContent()).includes('visdomstand · '+numbers[i]));
   await page.locator('.mark-panel [data-kind="gap"]').click();
  }
 }
 await page.locator('[data-save]').click();
 await page.locator('#view .tray-stage').press('Enter');
 for(const jaw of ['upper','lower']){
  await page.locator('[data-arch="'+jaw+'"]').click();
  for(const id of ['10','25']){
   await page.locator('.mark-panel select').selectOption(id);
   assert.equal(await page.locator('.mark-panel [data-kind="gap"]').getAttribute('aria-pressed'),'true');
  }
 }
 assert.deepEqual(errors,[]);
 console.log('PASS: stable sheet and canvas on tooth taps; separate incisors; drafts across teeth and jaws; combined save; toggle removal; wisdom teeth and jaw-specific names; no browser errors.');
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
