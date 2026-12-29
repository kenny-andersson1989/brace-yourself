// Ett frontfoto per fotografering. Äldre vinklar kan fortfarande visas i galleriet.
import { tr } from './changes.js';
import { ANGLES } from './store.js';
import * as photos from './photos.js';
import { icon, esc, toast, openSheet } from './ui.js';
import { todayStr } from './dates.js';
import { haptic, plugin } from './native.js';
import { t } from './i18n.js';

// Vinklarnas namn sparas på svenska i ANGLES och översätts när de visas.
export const angleLabel = (id) => t(ANGLES.find((a) => a.id === id)?.label || '');

// Kamerans stödlinjer ligger ovanför videon och följer inte med i fotot.
export function faceGuide() {
  return `<svg class="face-guide" viewBox="0 0 240 300" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
    <path d="M120 16C68 16 39 55 39 116c0 70 35 164 81 164s81-94 81-164C201 55 172 16 120 16Z" stroke-width="2" opacity=".8"/>
    <path d="M59 118h43m36 0h43M120 37v96m0 95v34" stroke-width="1.5" stroke-dasharray="4 6" opacity=".6"/>
    <path class="teeth-guide" d="M70 173q26-13 50-8 24-5 50 8-20 34-50 34t-50-34Zm4 1q46 20 92 0M120 156v14m0 31v14" stroke-width="2.5"/>
  </svg>`;
}

const teethCue = () => tr('Håll tänderna ihop. Dra isär läpparna så brett du kan och visa båda tandraderna.',
  'Keep your teeth together. Pull your lips apart as far as you can to show both rows of teeth.');

function photoGuide({ onClose }) {
  openSheet(`<h2 class="h2">${t('Så blir fotona bra')}</h2>
    <div class="guide-example">${faceGuide()}</div>
    <p>${t('Stå vänd mot ett fönster eller tänd en lampa framför dig. Undvik blixt, den ger reflexer.')}</p>
    <p>${tr('Håll mobilen rakt framför dig och passa in hela ansiktet i konturen. Centrera framtänderna i den markerade munnen.', 'Hold the phone straight in front of you and fit your entire face inside the outline. Center your front teeth inside the mouth guide.')} ${teethCue()}</p>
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
          ${faceGuide()}
        </div>
        <img class="shot hidden" alt="${t('Fotot du just tog')}">
        <div data-c="nocam" class="hidden" style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center">
          <span class="soft">${t('Kameran kunde inte startas här. Välj eller ta en bild med telefonens kamera i stället.')}</span>
          <label class="btn">${icon('camera', 18)} ${t('Välj bild')}<input type="file" accept="image/*" capture="user" class="sr-only" data-c="file"></label>
        </div>
      </div>
      <div class="bottom">
        <div data-c="ghostrow" class="seg">
          <button data-c="guide" aria-pressed="true">${tr('Guide','Guide')}</button>
          <button data-c="previous" class="hidden" aria-pressed="false">${tr('Förra fotot','Last photo')}</button>
          <button data-c="off" aria-pressed="false">${tr('Av','Off')}</button>
        </div>
        <div data-c="shootrow"><button class="plain capture-tips" data-c="tips">${tr('Fototips','Photo tips')}</button><button class="shutter" data-c="shoot" aria-label="${t('Ta foto')}" disabled></button></div>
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

  const guide = $('.face-guide');
  const control = key => $('[data-c="'+key+'"]');
  const show = (el,visible) => el.classList.toggle('hidden',!visible);

  // Samma utsnitt för video och tidigare foto, även om det tidigare fotot togs i andra orienteringen.
  function resizeFrame() {
    const ratio = mode === 'previous' && ghost.naturalHeight ? ghost.naturalWidth / ghost.naturalHeight : 0;
    if (!ratio) {
      frame.style.width = frame.style.height = '';
      return;
    }
    frame.style.width = Math.min(stage.clientWidth, stage.clientHeight * ratio) + 'px';
    frame.style.height = Math.min(stage.clientHeight, stage.clientWidth / ratio) + 'px';
  }
  const frameObserver = new ResizeObserver(resizeFrame);
  frameObserver.observe(stage);
  const shutterListener = hardware?.addListener?.('shutter', () => control('shoot').click()).catch(() => null);
  let lastReady;
  function syncShutter(open = true) {
    const enabled = open && ready && !preview && !tipsOpen;
    control('shoot').disabled = !enabled;
    if (open && enabled === lastReady) return;
    lastReady = enabled;
    hardware?.setState?.({ open, ready: enabled }).catch(() => {});
  }

  function refresh() {
    const live=!!stream && !preview;
    show(guide,live && mode==='guide');
    show(ghost,live && mode==='previous');
    show(control('nocam'),!starting && !stream && !preview);
    show(control('reviewrow'),!!preview);
    show(control('shootrow'),live);
    show(control('ghostrow'),live);
    show($('.bottom'),!!preview || live);
    control('flip').disabled=!!preview;
    control('hint').textContent=preview?t('Fotot du just tog'):live?teethCue():'';
    for(const key of ['guide','previous','off'])control(key).setAttribute('aria-pressed',String(mode===key));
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
    refresh();
  }

  video.oncanplay=()=>{
    ready=!!stream && video.readyState>=2;
    syncShutter();
  };

  function stopCamera() {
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
    c.width = Math.round(w);
    c.height = Math.round(h);
    const g = c.getContext('2d');
    // Spara som det syns på skärmen (spegelvänt för selfiekameran), så att jämförelser blir rätt.
    if (facing === 'user') { g.translate(c.width, 0); g.scale(-1, 1); }
    g.drawImage(video, (video.videoWidth-w)/2, (video.videoHeight-h)/2, w, h, 0, 0, c.width, c.height);
    review(await photos.shrink(c));
  }

  function finish(count=0) {
    ++request;
    stopCamera();
    frameObserver.disconnect();
    syncShutter(false);
    shutterListener?.then(listener => listener?.remove()).catch(() => {});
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
    if(['guide','previous','off'].includes(action)){
      mode=action;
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
