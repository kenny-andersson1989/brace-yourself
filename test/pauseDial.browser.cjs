// Run with www served at APP_URL, and Playwright installed.
const {chromium}=require('playwright');const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(process.env.APP_URL||'http://127.0.0.1:3000');
 await page.evaluate(async()=>{
  const {defaults,setup}=await import('/js/store.js');const {startBreak}=await import('/js/routine.js');
  const {openPauseDial}=await import('/js/pauseDial.js');const {closeSheet}=await import('/js/ui.js');
  const {ctx,go}=await import('/js/core.js');
  ctx.state=setup(defaults(),{total:20,current:1,startedOn:'2027-01-01',interval:10,wearGoal:22,changeTime:'20:00'});ctx.state.settings.pauseMinutes=60;go('idag');
  openPauseDial(ctx.state,n=>{window.startedPause=startBreak(ctx.state,n);closeSheet()});
 });
 assert.equal(await page.locator('#pause-minutes').inputValue(),'15');
 await page.waitForTimeout(400);
 const box=await page.locator('.pause-wheel').boundingBox();
 const point=angle=>({x:box.x+box.width/2+Math.sin(angle)*box.width*.42,y:box.y+box.height/2-Math.cos(angle)*box.height*.42});
 const touch=await page.context().newCDPSession(page);
 async function turn(start,turns){
  const initial=point(start);await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[initial]});
  for(let i=1;i<=Math.abs(turns)*60;i++){const p=point(start+Math.sign(turns)*i*Math.PI/30);await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[p]});}
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 }
 // Two complete turns; starting away from the thumb must not reset the value.
 await turn(0,2);assert.equal(await page.locator('#pause-minutes').inputValue(),'135');
 await turn(Math.PI/2,.5);assert.equal(await page.locator('#pause-minutes').inputValue(),'165');
 await turn(Math.PI,-1.5);assert.equal(await page.locator('#pause-minutes').inputValue(),'75');
 await page.locator('.pause-form [type="submit"]').click();
 const result=await page.evaluate(async()=>{
  const st=window.startedPause;const {plan}=await import('/js/notify.js');
  return {saved:st.settings.pauseMinutes,duration:(st.routine.finish-st.routine.start)/60000,
    reminder:plan(st,new Date(st.routine.start)).some(n=>n.kind==='out'&&+n.at===st.routine.finish)};
 });
 assert.deepEqual(result,{saved:75,duration:75,reminder:true});
 assert.deepEqual(errors,[]);await browser.close();
 console.log('PASS multiple turns, lifting and regrabbing, reverse rotation, 75-minute pause and reminder.');
})().catch(e=>{console.error(e);process.exit(1)});
