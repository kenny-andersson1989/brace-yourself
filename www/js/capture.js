// Ett frontfoto per fotografering. Äldre vinklar kan fortfarande visas i galleriet.
import { tr } from './changes.js';
import { ANGLES } from './store.js';
import * as photos from './photos.js';
import { icon, esc, toast, openSheet } from './ui.js';
import { todayStr } from './dates.js';
import { haptic, plugin } from './native.js';
import { t } from './i18n.js';
import { allowsMotion } from './motion.js';

// Vinklarnas namn sparas på svenska i ANGLES och översätts när de visas.
export const angleLabel = (id) => t(ANGLES.find((a) => a.id === id)?.label || '');

// Kamerans stödlinjer ligger ovanför videon och följer inte med i fotot.
function teethGuide() {
  // Spegla samma halva kring framtändernas skarv. Bettlinjen delas av båda raderna.
  const half = `
    <path stroke-width="6" d="M0 54 C28 39 61 32 88 43 Q96 47 103 43
      C123 30 142 23 162 33 Q171 39 180 34 Q203 22 229 30 Q235 32 242 28
      Q267 17 283 17 C311 14 296 79 269 96
      C288 122 246 160 180 174 Q152 186 119 189 Q87 199 61 196 Q26 205 0 200"/>
    <path stroke-width="4.5" d="M0 137 Q8 142 62 139 Q94 138 102 128
      Q143 137 167 119 Q207 134 224 112 Q251 119 261 98 L269 96"/>
    <path stroke-width="2.4" d="M17 46 Q1 57 0 90
      M88 43 C104 54 107 109 102 128
      M162 33 C173 48 177 98 167 119
      M229 30 Q237 76 224 112
      M62 139 Q65 178 61 196
      M118 131 Q130 139 119 189
      M167 119 Q187 130 180 174
      M224 112 Q234 122 228 154"/>`;
  return `<svg class="teeth-guide" viewBox="-312 -10 624 226" preserveAspectRatio="xMidYMid meet"
      aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
    ${half}<g transform="scale(-1 1)">${half}</g>
    <path stroke-width="2.4" d="M0 90 V200"/>
    <path stroke-width="6" d="M0 2 V38"/>
  </svg>`;
}

export const teethCue = () => tr('Håll tänderna ihop och dra isär läpparna så brett som möjligt så att båda tandraderna syns.',
  'Keep your teeth together. Pull your lips apart as far as you can to show both rows of teeth.');

function photoGuide({ onClose }) {
  openSheet(`<h2 class="h2">${t('Så blir fotona bra')}</h2>
    <div class="guide-example">${teethGuide()}</div>
    <p>${t('Stå vänd mot ett fönster eller tänd en lampa framför dig. Undvik blixt, den ger reflexer.')}</p>
    <p>${tr('Centrera framtänderna under mittstrecket. Följ bettlinjen och justera avståndet så att tandraderna ryms i guiden.', 'Center your front teeth under the short mark. Align your bite with the middle curve and adjust the distance to fit both rows inside the guide.')} ${teethCue()}</p>
    <p class="small soft">${tr('Guiden syns bara i kameran. Nästa gång kan du också passa in tänderna mot ditt förra foto.', 'The guide is visible only in the camera. Next time you can also line up your teeth with your previous photo.')}</p>
    <button class="btn" data-act="close-sheet">${t('Stäng')}</button>`, { onClose });
}

export function openCapture({idx,title,onDone}) {
  const root = document.getElementById('overlay-root');
  document.body.classList.add('no-tabs');
  let stream = null;
  let facing = 'user';
  let mode='guide';
  let request=0;
  let saving=false;
  let starting=true;
  let ready=false;
  let tipsOpen=false;
  let streamTimer;
  let preview = null; // { blob, url }
  const hardware = plugin('CameraControls');

  root.innerHTML = `
    <div class="overlay capture" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="top">
        <button class="iconbtn" data-c="close" aria-label="${t('Stäng')}">${icon('close')}</button>
        <div style="text-align:center;min-width:0"><div class="title">${esc(title)}</div><div class="small muted" data-c="hint"></div></div>
        <button class="iconbtn" data-c="flip" aria-label="${t('Byt kamera')}">${icon('flip')}</button>
      </div>
      <div class="stage">
        <div class="camera-frame">
          <video playsinline autoplay muted></video>
          <img class="ghost hidden" alt="">
          ${teethGuide()}
        </div>
        <img class="shot hidden" alt="${t('Fotot du just tog')}">
        <div data-c="nocam" class="hidden" style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center">
          <span class="soft">${t('Kameran kunde inte startas här. Välj eller ta en bild med telefonens kamera i stället.')}</span>
          <label class="btn">${icon('camera', 18)} ${t('Välj bild')}<input type="file" accept="image/*" capture="user" class="sr-only" data-c="file"></label>
        </div>
      </div>
      <div class="bottom">
        <div data-c="shootrow" class="camera-controls">
          <div class="seg camera-guides">
            <button data-c="guide" aria-pressed="true">${tr('Guide','Guide')} ${icon('check',14)}</button>
            <button data-c="previous" class="hidden" aria-pressed="false">${tr('Förra fotot','Last photo')}</button>
          </div>
          <button class="shutter" data-c="shoot" aria-label="${t('Ta foto')}" disabled></button>
          <button class="plain capture-tips" data-c="tips">${tr('Fototips','Photo tips')}</button>
        </div>
        <div class="grid2 hidden" data-c="reviewrow">
          <button class="btn ghost" data-c="retake">${t('Ta om')}</button>
          <button class="btn" data-c="use">${icon('check', 18, 2)} ${t('Använd')}</button>
        </div>
      </div>
    </div>`;

  const overlay = root.firstElementChild;
  const $ = sel => overlay.querySelector(sel);
  const video = $('video');
  const stage = $('.stage');
  const frame = $('.camera-frame');
  const ghost = $('.ghost');
  const shot = $('.shot');

  const guide = $('.teeth-guide');
  const control = key => $('[data-c="'+key+'"]');
  const show = (el,visible) => el.classList.toggle('hidden',!visible);
  let physicalAngle = null;
  let iconAngle = 0;
  const sideways = () => physicalAngle === 90 || physicalAngle === -90;

  function resizeFrame() {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    const matchPrevious = physicalAngle === null && mode === 'previous' && ghost.naturalHeight;
    const ratio = matchPrevious ? ghost.naturalWidth / ghost.naturalHeight : 16/9;
    const frameWidth = Math.min(width, height * ratio);
    const frameHeight = matchPrevious ? Math.min(height, width / ratio) : height;
    frame.style.width = frameWidth + 'px';
    frame.style.height = frameHeight + 'px';
    frame.style.setProperty('--image-width', (sideways() ? frameHeight : frameWidth) + 'px');
    frame.style.setProperty('--image-height', (sideways() ? frameWidth : frameHeight) + 'px');
    shot.style.width = (sideways() ? height : width) + 'px';
    shot.style.height = (sideways() ? width : height) + 'px';
  }

  function setPhysicalAngle(angle) {
    if (![0, 90, -90, 180].includes(angle) || angle === physicalAngle) return;
    const previous = physicalAngle ?? 0;
    iconAngle += (angle - previous + 540) % 360 - 180;
    physicalAngle = angle;
    overlay.style.setProperty('--camera-angle', angle + 'deg');
    overlay.style.setProperty('--camera-icon-angle', iconAngle + 'deg');
    overlay.toggleAttribute('data-camera-sideways', sideways());
    resizeFrame();
  }
  const frameObserver = new ResizeObserver(resizeFrame);
  frameObserver.observe(stage);
  const orientation = matchMedia('(orientation: landscape)');
  let rotation;
  function softenRotation() {
    rotation?.cancel();
    if (allowsMotion() && !document.hidden && (ready || preview)) {
      rotation = stage.animate([{ opacity:.82 }, { opacity:1 }], { duration:200, easing:'ease-out' });
    }
  }
  orientation.addEventListener('change', softenRotation);
  // Capacitor på iOS returnerar ett handtag direkt, medan webbproxyer kan returnera ett löfte.
  const listen = (event, handler) => Promise.resolve()
    .then(() => hardware?.addListener?.(event, handler)).catch(() => null);
  const listeners = [
    listen('shutter', () => control('shoot').click()),
    listen('orientation', ({ angle }) => { if (overlay.isConnected) setPhysicalAngle(angle); }),
  ];
  let lastReady;
  function syncShutter(open = true) {
    const enabled = open && ready && !preview && !tipsOpen;
    control('shoot').disabled = !enabled;
    if (open && enabled === lastReady) return;
    lastReady = enabled;
    hardware?.setState?.({ open, ready: enabled })?.then(result => {
      if (open && overlay.isConnected && physicalAngle === null) setPhysicalAngle(result?.angle);
    }).catch(() => {});
  }

  function refresh() {
    const live=!!stream && !preview;
    show(guide,live && mode==='guide');
    show(ghost,live && mode==='previous');
    show(control('nocam'),!starting && !stream && !preview);
    show(control('reviewrow'),!!preview);
    show(control('shootrow'),live);
    show($('.bottom'),!!preview || live);
    control('flip').disabled=!!preview;
    control('hint').textContent=preview?t('Fotot du just tog'):live?teethCue():'';
    for(const key of ['guide','previous'])control(key).setAttribute('aria-pressed',String(mode===key));
    resizeFrame();
    syncShutter();
  }

  async function startCamera() {
    stopCamera();
    const id=++request;
    starting=true;
    refresh();
    try {
      const feed=await navigator.mediaDevices.getUserMedia({video:{facingMode:facing,width:{ideal:1920},height:{ideal:1440}},audio:false});
      if(id!==request || !overlay.isConnected || preview){
        feed.getTracks().forEach(track=>track.stop());
        return;
      }
      stream=feed;
      video.srcObject=stream;
      video.classList.toggle('mirror',facing==='user');
    } catch {
      if(id!==request)return;
    }
    starting=false;
    if (stream) {
      streamTimer = setTimeout(() => { if (!ready && id === request) { stopCamera(); refresh(); } }, 5000);
    }
    refresh();
  }

  video.oncanplay=()=>{
    ready=!!stream && video.readyState>=2 && video.videoWidth > 0;
    if (ready) clearTimeout(streamTimer);
    syncShutter();
  };

  function stopCamera() {
    clearTimeout(streamTimer);
    ready=false;
    stream?.getTracks().forEach(track=>track.stop());
    stream=null;
    video.srcObject=null;
  }

  async function loadGhost(){
    const prev=await photos.previous('front',idx);
    if(!prev || !overlay.isConnected)return;
    ghost.onload=()=>{
      show(control('previous'),true);
      resizeFrame();
    };
    ghost.src=await photos.url(prev.id);
  }

  function review(blob) {
    if(!overlay.isConnected || !blob)return;
    preview = { blob, url: URL.createObjectURL(blob) };
    shot.src = preview.url;
    show(shot,true);
    refresh();
  }
  function endReview(){
    if(preview)URL.revokeObjectURL(preview.url);
    preview=null;
    shot.removeAttribute('src');
    show(shot,false);
    refresh();
  }

  async function shoot() {
    if (!ready || !video.videoWidth || !video.clientWidth || !video.clientHeight) return;
    haptic('MEDIUM');
    const c = document.createElement('canvas');
    // Behåll det utsnitt som visas med object-fit: cover i kameran.
    const ratio = video.clientWidth / video.clientHeight;
    const w = Math.min(video.videoWidth, video.videoHeight * ratio);
    const h = Math.min(video.videoHeight, video.videoWidth / ratio);
    const cropWidth = Math.round(w);
    const cropHeight = Math.round(h);
    c.width = sideways() ? cropHeight : cropWidth;
    c.height = sideways() ? cropWidth : cropHeight;
    const g = c.getContext('2d');
    // Lägg fotot på rätt ledd utan att flytta kameravyn. Speglingen följer telefonens läge.
    g.translate(c.width/2, c.height/2);
    g.rotate(-(physicalAngle ?? 0) * Math.PI/180);
    if (facing === 'user') g.scale(sideways() ? 1 : -1, sideways() ? -1 : 1);
    g.drawImage(video, (video.videoWidth-w)/2, (video.videoHeight-h)/2, w, h, -cropWidth/2, -cropHeight/2, cropWidth, cropHeight);
    review(await photos.shrink(c));
  }

  function finish(count=0) {
    ++request;
    stopCamera();
    frameObserver.disconnect();
    orientation.removeEventListener('change', softenRotation);
    rotation?.cancel();
    syncShutter(false);
    for (const listener of listeners) listener.then(handle => handle?.remove()).catch(() => {});
    if(preview)URL.revokeObjectURL(preview.url);
    overlay.remove();
    document.body.classList.remove('no-tabs');
    if(count)toast(tr('Foto sparat','Photo saved'));
    onDone?.(count);
  }

  overlay.addEventListener('click',async e=>{
    const action=e.target.closest('button')?.dataset.c;
    if(saving || !action)return;
    if(action==='close')return finish();
    if(action==='tips'){
      tipsOpen=true;
      syncShutter();
      return photoGuide({onClose:()=>{
        tipsOpen=false;
        if(overlay.isConnected)syncShutter();
      }});
    }
    if(action==='flip'){
      facing=facing==='user'?'environment':'user';
      return startCamera();
    }
    if(action==='guide'||action==='previous'){
      mode=mode===action?'off':action;
      return refresh();
    }
    if(action==='retake')return endReview();
    saving=true;
    try{
      if(action==='shoot')await shoot();
      if(action==='use' && preview){
        await photos.add({idx,angle:'front',blob:preview.blob,date:todayStr()});
        finish(1);
      }
    }catch{
      toast(tr('Fotot kunde inte sparas. Försök igen.','Could not save photo. Try again.'));
    }finally{saving=false;}
  });
  control('file').onchange=async e=>{
    const file=e.target.files?.[0];
    if(!file)return;
    const url=URL.createObjectURL(file);
    try{review(await photos.shrink(await photos.loadImage(url)));}
    catch{toast(tr('Bilden kunde inte öppnas.','Could not open image.'));}
    finally{URL.revokeObjectURL(url);e.target.value='';}
  };
  loadGhost().catch(()=>show(control('previous'),false));
  startCamera();
}
