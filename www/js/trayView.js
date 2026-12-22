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
const expand='<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6m-16 4v6h6M20 4l-7 7M4 20l7-7"/></svg>';

export function trayView(number,fallback){
  const help=tr('Dra för att rotera. Tryck på ett område för att anteckna.','Drag to rotate. Tap an area to add a note.');
  const reset=tr('Återställ vyn','Reset view');
  const label=tr('Skena ','Aligner ')+number;
  return `<div class="journey-image">
    <button class="tray-stage" type="button" aria-label="${label}. ${help}" aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Home">
      ${fallback}<canvas aria-hidden="true"></canvas>
      <span class="tray-hint" aria-hidden="true">${tr('Dra för att rotera','Drag to rotate')}<br>${tr('Tryck för att anteckna','Tap to add a note')}</span>
    </button>
    <button class="iconbtn tray-reset" type="button" aria-label="${reset}">${icon('flip',18)}</button>
    <button class="iconbtn tray-expand" type="button" aria-label="${tr('Visa skenan i helskärm','Expand aligner')}">${expand}</button>
    <dialog class="tray-modal" aria-label="${label} ${tr('i 3D','in 3D')}">
      <header class="between"><div><h2 class="h2">${label}</h2>
        <p class="small soft">${tr('Generell 3D-modell','Generic 3D model')}</p></div>
        <button class="iconbtn" type="button" data-tray-close aria-label="${tr('Stäng','Close')}">${icon('close')}</button>
      </header>
      <div class="tray-large"></div>
      <p class="small soft">${help}</p>
      <div class="tray-tools row">
        <span aria-hidden="true">−</span>
        <input aria-label="${tr('Förstoring','Zoom')}" type="range" min="1" max="2.25" step=".05" value="1">
        <span aria-hidden="true">+</span>
        <button class="iconbtn" type="button" data-tray-reset aria-label="${reset}">${icon('flip',18)}</button>
      </div>
    </dialog>
  </div>`;
}

export function mountTray(openNote){
  const box=document.querySelector('.journey-image');
  if(!box)return;
  try{box.classList.toggle('tray-learned',localStorage.getItem(hintKey)==='1');}catch{/* Keep the hint. */}
  const stage=box.querySelector('.tray-stage');
  const dialog=box.querySelector('dialog');
  const zoom=dialog.querySelector('input');
  const canvas=stage.querySelector('canvas');
  const renderer=trayRenderer(canvas);
  if(!renderer){
    stage.onclick=()=>openNote();
    return;
  }
  let yaw=0,pitch=startPitch,gesture,frame,tap;
  const render=()=>{
    frame=0;
    if(!box.isConnected)return;
    renderer.draw(yaw,pitch,!!gesture?.moved,dialog.open?Number(zoom.value):1);
    box.classList.add('tray-ready');
    const turned=yaw!==0||pitch!==startPitch;
    if(turned)rememberRotation(box);
    box.classList.toggle('turned',turned);
  };
  const redraw=()=>{if(!frame)frame=requestAnimationFrame(render);};
  const reset=()=>{
    yaw=0;pitch=startPitch;zoom.value='1';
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
  changes.observe(document.getElementById('view'),{childList:true});
  changes.observe(document.documentElement,{attributeFilter:['data-mode']});

  function noteAt(x,y){
    const area=renderer.pick(x,y);
    if(!area){
      // A tap on the inline hint also opens the journal, without a region.
      const bounds=stage.querySelector('.tray-hint').getBoundingClientRect();
      if(x<bounds.left||x>bounds.right||y<bounds.top||y>bounds.bottom)return;
    }
    const names=[null,tr('Framtänder','Incisors'),tr('Hörntand','Canine'),
      tr('Främre kindtänder','Premolars'),tr('Bakre kindtänder','Molars')];
    if(dialog.open)dialog.close();
    openNote(names[area]);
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
      if(dialog.open)dialog.close();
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
  box.querySelector('.tray-expand').onclick=()=>{
    dialog.querySelector('.tray-large').append(stage);
    dialog.showModal();
    redraw();
  };
  box.querySelector('.tray-reset').onclick=reset;
  dialog.querySelector('[data-tray-reset]').onclick=reset;
  dialog.querySelector('[data-tray-close]').onclick=()=>dialog.close();
  dialog.onclose=()=>{
    box.prepend(stage);
    zoom.value='1';
    redraw();
  };
  zoom.oninput=redraw;
  redraw();
}
