import { tr } from './changes.js';
import { icon } from './ui.js';
import { trayRenderer } from './trayRenderer.js';

const startPitch=.66;
const hintKey='braceyourself.trayRotated';
function rememberRotation(box){
  if(box.classList.contains('tray-learned'))return;
  box.classList.add('tray-learned');
  try{localStorage.setItem(hintKey,'1');}catch{/* Storage is optional. */}
}

export function trayView(number,fallback,progress=0){
  const help=tr('Dra för att rotera. Tryck på ett område för att markera.','Drag to rotate. Tap an area to mark it.');
  const reset=tr('Återställ vyn','Reset view');
  const label=tr('Skena ','Aligner ')+number;
  return `<div class="journey-image" style="--treatment:${progress}">
    <button class="tray-stage" type="button" aria-label="${label}. ${help}" aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Home">
      ${fallback}<canvas aria-hidden="true"></canvas>
      <span class="tray-hint" aria-hidden="true">${tr('Dra för att rotera','Drag to rotate')}<br>${tr('Tryck för att markera','Tap to mark')}</span>
    </button>
    <button class="iconbtn tray-reset" type="button" aria-label="${reset}">${icon('flip',18)}</button>
  </div>`;
}

export function mountTray(openNote,jaw,getMarks,pose={},root=document,getSelected=()=>null){
  const box=root.querySelector('.journey-image');
  if(!box)return;
  try{box.classList.toggle('tray-learned',localStorage.getItem(hintKey)==='1');}catch{/* Keep the hint. */}
  const stage=box.querySelector('.tray-stage');
  const canvas=stage.querySelector('canvas');
  let renderer=trayRenderer(canvas,jaw);
  if(!renderer){
    stage.onclick=()=>openNote();
    return;
  }
  let yaw=pose.yaw??0,pitch=pose.pitch??startPitch,gesture,frame,tap;
  const render=()=>{
    frame=0;
    if(!box.isConnected)return;
    pose.yaw=yaw; pose.pitch=pitch;
    renderer.draw(yaw,pitch,getMarks(),getSelected());
    box.classList.add('tray-ready');
    const turned=yaw!==0||pitch!==startPitch;
    if(turned)rememberRotation(box);
    box.classList.toggle('turned',turned);
  };
  const redraw=()=>{if(!frame)frame=requestAnimationFrame(render);};
  const reset=()=>{
    yaw=0;pitch=startPitch;
    redraw();
  };
  const resize=new ResizeObserver(redraw);
  resize.observe(stage);
  const changes=new MutationObserver(()=>{
    if(box.isConnected){redraw();return;}
    cancelAnimationFrame(frame);
    resize.disconnect();
    changes.disconnect();
  });
  changes.observe(document.body,{childList:true,subtree:true});
  changes.observe(document.documentElement,{attributeFilter:['data-mode']});

  function noteAt(x,y){
    const area=renderer.pick(x,y);
    if(!area){
      // A tap on the inline hint also opens the journal, without a region.
      const bounds=stage.querySelector('.tray-hint').getBoundingClientRect();
      if(x<bounds.left||x>bounds.right||y<bounds.top||y>bounds.bottom)return;
    }
    openNote(area);
  }

  stage.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    tap=null;
    stage.setPointerCapture(e.pointerId);
    gesture={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch,moved:false};
  };
  stage.onpointermove=e=>{
    if(gesture?.id!==e.pointerId)return;
    const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
    if(!gesture.moved && Math.hypot(dx,dy)<6)return;
    gesture.moved=true;
    yaw=gesture.yaw+dx*.014;
    pitch=gesture.pitch+dy*.014;
    redraw();
  };
  stage.onpointerup=e=>{
    if(gesture?.id!==e.pointerId)return;
    if(!gesture.moved)tap={x:e.clientX,y:e.clientY};
    else redraw();
    gesture=null;
  };
  stage.onlostpointercapture=stage.onpointercancel=()=>{
    if(gesture){gesture=null;redraw();}
  };
  stage.onclick=e=>{
    // Opening on pointerup would send the following touch click to the sheet backdrop.
    if(tap)noteAt(tap.x,tap.y);
    else if(e.detail===0){
      openNote();
    }
    tap=null;
  };
  stage.onkeydown=e=>{
    if(e.key==='Home')reset();
    else if(e.key==='ArrowRight')yaw+=.22;
    else if(e.key==='ArrowLeft')yaw-=.22;
    else if(e.key==='ArrowUp')pitch-=.22;
    else if(e.key==='ArrowDown')pitch+=.22;
    else return;
    e.preventDefault();
    redraw();
  };
  box.querySelector('.tray-reset').onclick=reset;
  redraw();
  return {
    redraw,
    setJaw(nextJaw){renderer=trayRenderer(canvas,nextJaw);redraw();}
  };
}
