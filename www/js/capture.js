// Ett frontfoto per fotografering. Äldre vinklar kan fortfarande visas i galleriet.
import { tr } from './changes.js';
import { ANGLES } from './store.js';
import * as photos from './photos.js';
import { icon, esc, toast, openSheet } from './ui.js';
import { register } from './core.js';
import { todayStr } from './dates.js';
import { haptic } from './native.js';
import { t } from './i18n.js';

// Vinklarnas namn sparas på svenska i ANGLES och översätts när de visas.
export const angleLabel = (id) => t(ANGLES.find((a) => a.id === id)?.label || '');

// Kamerans stödlinjer ligger ovanför videon och följer inte med i fotot.
export function faceGuide() {
  const side = `
    <path d="M142 20 C73 27 39 85 43 165 C46 222 55 266 79 298 Q118 349 150 351" opacity=".52"/>
    <path d="M24 161h29 M68 161h63" stroke-dasharray="5 8" opacity=".65"/>
    <path d="M78 157 Q99 143 122 157 M148 187 Q145 201 140 210 Q138 216 147 217 Q155 218 160 222"/>
    <path d="M160 247 C141 244 124 252 96 244 Q116 279 160 279
             M99 248 Q121 262 160 262" fill="currentColor" fill-opacity=".09"/>
    <path d="M140 248v12 M122 250l1 7 M149 264v14 M132 262l1 13 M115 257l3 11" stroke-width="1.4" opacity=".65"/>`;
  return `<svg class="face-guide" viewBox="0 0 320 380" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
    ${side}<g transform="translate(320 0) scale(-1 1)">${side}</g>
    <path d="M160 248v13 M150 351q10 2 20 0"/>
    <path d="M160 82v55" stroke-dasharray="4 9" opacity=".5"/>
  </svg>`;
}

export function photoGuide() {
  openSheet(`<h2 class="h2">${t('Så blir fotona bra')}</h2>
    <div class="guide-example">${faceGuide()}</div>
    <p>${t('Stå vänd mot ett fönster eller tänd en lampa framför dig. Undvik blixt, den ger reflexer.')}</p>
    <p>${tr('Håll mobilen rakt framför ansiktet. Flytta den tills ögonen och näsan följer linjerna. Le så att både övre och nedre tandraden syns.', 'Hold the phone straight in front of you. Line up your eyes and nose with the guide. Smile to show both rows of teeth.')}</p>
    <p class="small soft">${tr('Guiden syns bara i kameran. Nästa gång kan du också passa in ansiktet mot ditt förra foto.', 'The guide is not saved. Next time you can also line up with your previous photo.')}</p>
    <button class="btn" data-act="close-sheet">${t('Stäng')}</button>`);
}
register({'photo-guide':photoGuide});

export function openCapture({idx,title,onDone}) {
  const root = document.getElementById('overlay-root');
  document.body.classList.add('no-tabs');
  let stream = null;
  let facing = 'user';
  let mode='guide';
  let request=0;
  let saving=false;
  let preview = null; // { blob, url }

  root.innerHTML = `
    <div class="overlay capture" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="top">
        <button class="iconbtn" data-c="close" aria-label="${t('Stäng')}">${icon('close')}</button>
        <div style="text-align:center;min-width:0"><div class="title">${esc(title)}</div><div class="small muted" data-c="hint"></div></div>
        <button class="iconbtn" data-c="flip" aria-label="${t('Byt kamera')}">${icon('flip')}</button>
      </div>
      <div class="stage">
        <video playsinline autoplay muted></video>
        <img class="ghost hidden" alt="">
        <img class="shot hidden" alt="${t('Fotot du just tog')}">
        ${faceGuide()}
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
        <div data-c="shootrow"><button class="plain capture-tips" data-act="photo-guide">${tr('Fototips','Photo tips')}</button><button class="shutter" data-c="shoot" aria-label="${t('Ta foto')}" disabled></button></div>
        <div class="grid2 hidden" data-c="reviewrow">
          <button class="btn ghost" data-c="retake">${t('Ta om')}</button>
          <button class="btn" data-c="use">${icon('check', 18, 2)} ${t('Använd')}</button>
        </div>
      </div>
    </div>`;

  const overlay = root.firstElementChild;
  const $ = sel => overlay.querySelector(sel);
  const video = $('video');
  const ghost = $('.ghost');
  const shot = $('.shot');

  const guide = $('.face-guide');
  const control = key => $('[data-c="'+key+'"]');
  const show = (el,visible) => el.classList.toggle('hidden',!visible);

  function refresh() {
    const live=!!stream && !preview;
    show(guide,live && mode==='guide');
    show(ghost,live && mode==='previous');
    show(control('nocam'),!stream && !preview);
    show(control('reviewrow'),!!preview);
    show(control('shootrow'),live);
    show(control('ghostrow'),live);
    show($('.bottom'),!!preview || live);
    control('flip').disabled=!!preview;
    control('hint').textContent=preview?t('Fotot du just tog'):
      !live?'':mode==='previous'?t('Passa in tänderna mot spökbilden'):
      mode==='guide'?tr('Passa in ögon och näsa. Visa båda tandraderna.','Align eyes and nose. Show both rows of teeth.'):t('Framifrån');
    for(const key of ['guide','previous','off'])control(key).setAttribute('aria-pressed',String(mode===key));
  }

  async function startCamera() {
    stopCamera();
    const id=++request;
    control('shoot').disabled=true;
    try {
      const feed=await navigator.mediaDevices.getUserMedia({video:{facingMode:facing,width:{ideal:1920},height:{ideal:1440}},audio:false});
      if(id!==request || !overlay.isConnected || preview){
        feed.getTracks().forEach(track=>track.stop());
        return;
      }
      stream=feed;
      video.srcObject=stream;
      video.classList.toggle('mirror',facing==='user');
      video.onloadedmetadata=()=>{control('shoot').disabled=false;};
    } catch {
      if(id!==request)return;
    }
    refresh();
  }

  function stopCamera() {
    stream?.getTracks().forEach(track=>track.stop());
    stream=null;
    video.srcObject=null;
  }

  async function loadGhost(){
    const prev=await photos.previous('front',idx);
    if(!prev || !overlay.isConnected)return;
    ghost.onload=()=>show(control('previous'),true);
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
    if (!stream || !video.videoWidth) return;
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
