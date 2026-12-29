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
export function faceGuide() {
  return `<svg class="face-guide" viewBox="0 0 240 300" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
    <path d="M120 17c-45 0-73 28-77 68-3 19-1 35 3 55 3 17 2 37 10 54 7 17 19 34 31 48 10 12 20 20 33 20s23-8 33-20c12-14 24-31 31-48 8-17 7-37 10-54 4-20 6-36 3-55-4-40-32-68-77-68Z" stroke-width="2" opacity=".8"/>
    <g stroke-width="1.45" opacity=".66">
      <path d="M45 115c-9-8-17-2-16 9 2 19 7 38 20 42m146-51c9-8 17-2 16 9-2 19-7 38-20 42M34 126c1-5 5-7 9-1m163 1c-1-5-5-7-9-1"/>
      <path d="M61 97c11-8 25-8 40-2m38 0c15-6 29-6 40 2M62 112c11-11 24-11 37 0-11 8-25 8-37 0Zm79 0c13-11 26-11 37 0-12 8-26 8-37 0Z"/>
      <path d="M74 107a7 7 0 1 0 13 0m66 0a7 7 0 1 0 13 0M112 116c-1 13-7 22-8 32-1 5 1 8 6 8m18-40c1 13 7 22 8 32 1 5-1 8-6 8m-17 1q7 6 14 0"/>
      <path d="M111 168q9 4 18 0m-24 64q15 5 30 0"/>
    </g>
    <g class="teeth-guide">
      <path d="M73 189c16-2 26-10 38-10 4 0 6 3 9 3s5-3 9-3c12 0 22 8 38 10-13 17-28 25-47 25s-34-8-47-25Z" stroke-width="2.6"/>
      <path d="M77 190c16 4 30 0 43 1 13-1 27 3 43-1-12 11-27 17-43 17s-31-6-43-17Zm12 7q31 7 62 0M120 192v14m-13-14 1 12m25-12-1 12" stroke-width="1.35" opacity=".92"/>
      <path d="M65 184v10m110-10v10" stroke-width="1.75" opacity=".85"/>
    </g>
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

  const guide = $('.face-guide');
  const control = key => $('[data-c="'+key+'"]');
  const show = (el,visible) => el.classList.toggle('hidden',!visible);

  // Samma utsnitt för video och tidigare foto, även om det tidigare fotot togs i andra orienteringen.
  function resizeFrame() {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    const ratio = mode === 'previous' && ghost.naturalHeight ? ghost.naturalWidth / ghost.naturalHeight : 16/9;
    frame.style.width = Math.min(width, height * ratio) + 'px';
    frame.style.height = mode === 'previous' ? Math.min(height, width / ratio) + 'px' : '100%';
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
  const shutterListener = Promise.resolve()
    .then(() => hardware?.addListener?.('shutter', () => control('shoot').click()))
    .catch(() => null);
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
    orientation.removeEventListener('change', softenRotation);
    rotation?.cancel();
    syncShutter(false);
    shutterListener.then(listener => listener?.remove()).catch(() => {});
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
