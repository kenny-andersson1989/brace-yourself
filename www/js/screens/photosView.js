import { allowsMotion } from '../motion.js';
import { preparePhoto, comparisonBlob } from '../comparison.js';
import { tr } from '../changes.js';
// Foton: frontbilder och galleri med tidigare vinklar, jämförelse före/efter och bildspel genom hela behandlingen.

import { ctx, register, actions } from '../core.js';
import * as photos from '../photos.js';
import { esc, icon, openSheet, closeSheet, confirmSheet, toast } from '../ui.js';
import { fmtShort, fmtDay } from '../dates.js';
import { openCapture, angleLabel, teethCue } from '../capture.js';
import { shareFile } from '../native.js';
import { todayStr } from '../dates.js';
import { t } from '../i18n.js';


// Enkel symbol när dagboken är tom. I kameran visas den mer precisa guiden.
function smileIcon() {
  return `<svg class="smile-icon" viewBox="0 0 160 160" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="80" cy="80" r="67" fill="currentColor" fill-opacity=".055" stroke="none"/>
    <path d="M26 56V43Q26 26 43 26H56 M104 134h13q17 0 17-17v-13 M26 104v13q0 17 17 17h13" stroke-width="4" opacity=".65"/>
    <path d="M48 72q10-14 20 0 M92 72q10-14 20 0" stroke-width="5"/>
    <path d="M55 92q25 12 50 0c-7 27-43 27-50 0Z" fill="currentColor" stroke-width="3"/>
    <path d="M124 13Q126 32 143 34Q126 36 124 55Q122 36 105 34Q122 32 124 13Z" fill="currentColor" stroke="none"/>
  </svg>`;
}

let selected;
const angle = 'front';

export function render() {
  const s = ctx.sched;
  if (!s) return '';
  return `
    <header class="top-bar photo-head"><h1 class="h2 hidden"></h1>
      <div class="row hidden" data-compare-tools>
        <button class="iconbtn" data-act="compare" aria-label="${t('Jämför')}">${icon('compare')}</button>
        <button class="iconbtn" data-act="slideshow" aria-label="${t('Spela upp')}">${icon('play')}</button>
      </div>
      <button class="iconbtn" data-act="gallery" aria-label="${tr('Galleri','Gallery')}">${icon('grid')}</button></header>
    <div id="viewer" aria-live="polite"></div>
    <button class="btn block" data-act="capture">${icon('camera',18)} ${t('Ta foto')} · ${t('Skena')} ${s.curIdx+1}</button>`;
}

function libraryError(box, retry) {
  if (!box?.isConnected) return;
  box.innerHTML = `<div class="empty" role="status"><p>${tr('Fotobiblioteket gick inte att läsa.', 'Could not read the photo library.')}</p>
    <button class="btn ghost">${tr('Försök igen', 'Try again')}</button></div>`;
  box.querySelector('button').onclick = retry;
}

export async function mounted() {
  const box=document.getElementById('viewer');
  let all;
  try { all = await photos.all(); }
  catch { libraryError(box, mounted); return; }
  if(!box?.isConnected)return;
  const list=all.filter(p=>p.angle===angle).sort((a,b)=>a.at-b.at);
  document.querySelector('[data-compare-tools]').classList.toggle('hidden',list.length<2);
  if(!list.length){
    box.innerHTML=`<div class="empty">${smileIcon()}<b>${tr('Ditt första leende','Your first smile')}</b>
      <p class="small soft">${teethCue()}</p></div>`;
    return;
  }
  mountViewer(box,list);
}

// Decode before swapping. A slow earlier request must never replace a newer photo.
async function displayPhoto(frame,photo,center=true){
  const request=photo.id+'-'+center;
  frame.dataset.request=request;
  let image;
  const current=()=>frame.isConnected && frame.dataset.request===request;
  try{
    const src=await photos.url(photo.id);
    if(!current())return;
    if(center){
      const prepared=await preparePhoto(src);
      image=prepared.crop || prepared.image;
    }else image=await photos.loadImage(src);
    image.setAttribute('aria-label',t('Foto'));
    image.draggable=false;
  }catch{
    if(current())frame.textContent=tr('Bilden kunde inte visas.','Unable to display photo.');
    return;
  }
  if(!current())return;
  const previous=frame.lastElementChild;
  frame.replaceChildren(image);
  frame.classList.toggle('centered',image.tagName==='CANVAS');
  if(!previous||!allowsMotion())return;
  previous.setAttribute('aria-hidden','true');
  frame.prepend(previous);
  // Keep the previous frame behind the new one so the background never flashes through.
  for(const animation of previous.getAnimations())animation.cancel();
  image.animate([{opacity:0},{opacity:1}],{duration:280,easing:'ease-out'}).onfinish=()=>previous.remove();
}

function photoTimeline(list){
  if(list.length<2)return '';
  return `<div class="photo-timeline">
    <div class="strip"></div>
    <div class="timeline-track">
      <span>${esc(fmtShort(list[0].date))}</span>
      <input type="range" min="0" max="${list.length-1}" step="1" aria-label="${tr('Fototidslinje','Photo timeline')}">
      <span>${esc(fmtShort(list.at(-1).date))}</span>
    </div>
  </div>`;
}

function mountViewer(box,list){
  const heading=document.querySelector('.photo-head h1');
  box.innerHTML=`<button class="focus-photo" data-act="zoom" aria-label="${tr('Förstora foto','Enlarge photo')}"></button>${photoTimeline(list)}`;
  const frame=box.querySelector('.focus-photo');
  const strip=box.querySelector('.strip'),slider=box.querySelector('input');
  let index=-1,stripStart=-1;
  function show(i){
    if(i===index||i<0||i>=list.length)return;
    index=i;
    const p=list[i];
    selected=p.id;
    heading.classList.remove('hidden');
    heading.innerHTML=`${t('Skena')} ${p.idx+1}<small>${esc(fmtDay(p.date))}</small>`;
    frame.dataset.id=p.id;
    displayPhoto(frame,p);
    if(!slider)return;
    slider.value=String(i);
    slider.style.setProperty('--along',100*i/(list.length-1)+'%');
    slider.setAttribute('aria-valuetext',`${t('Skena')} ${p.idx+1}, ${fmtDay(p.date)} (${i+1}/${list.length})`);
    const first=Math.max(0,Math.min(i-2,list.length-5));
    if(first!==stripStart){
      stripStart=first;
      const focused=strip.contains(document.activeElement);
      strip.innerHTML=list.slice(first,first+5).map((photo,j)=>`<button data-index="${first+j}" aria-label="${t('Skena')} ${photo.idx+1}, ${esc(fmtDay(photo.date))}"><img alt=""></button>`).join('');
      for(const button of strip.children){
        const n=Number(button.dataset.index);
        button.onclick=()=>show(n);
        photos.url(list[n].id).then(src=>{if(button.isConnected)button.firstElementChild.src=src;});
      }
      if(focused)strip.children[i-first].focus({preventScroll:true});
    }
    for(const button of strip.children)button.setAttribute('aria-pressed',String(Number(button.dataset.index)===i));
  }
  if(slider)slider.oninput=()=>show(Number(slider.value));
  let start;
  frame.ontouchstart=e=>start=e.touches[0];
  frame.ontouchend=e=>{
    if(!start)return;
    const end=e.changedTouches[0], dx=end.clientX-start.clientX;
    if(Math.abs(dx)>45 && Math.abs(dx)>Math.abs(end.clientY-start.clientY))show(index-Math.sign(dx));
    start=null;
  };
  const initial=list.findIndex(p=>p.id===selected);
  show(initial<0?list.length-1:initial);
}

async function gallery(){
  const panel=openSheet(`<h2 class="h2">${tr('Galleri','Gallery')}</h2><div class="photos"></div>`);
  const grid=panel.querySelector('.photos');
  let list;
  try { list = await photos.all(); }
  catch { libraryError(grid, gallery); return; }
  if (!grid.isConnected) return;
  if (!list.length) {
    grid.outerHTML = `<section id="photo-grid" class="card tight" style="align-items:center;text-align:center;padding:28px 18px">
      <span class="badge">${icon('camera', 18)}</span>
      <p class="soft">${t`Inga foton ${angleLabel(angle).toLowerCase()} än.`}</p></section>`;
    return;
  }
  grid.innerHTML = list.map((p) => `<button data-act="photo-open" data-id="${esc(p.id)}" aria-label="${t`Skena ${p.idx + 1}`}, ${esc(fmtDay(p.date))}"><img alt="" data-src="${esc(p.id)}"><span>${t`Skena ${p.idx + 1}`} · ${esc(angleLabel(p.angle))}</span></button>`).join('');
  for (const img of grid.querySelectorAll('img[data-src]')) {
    try { img.src = await photos.url(img.dataset.src); }
    catch { img.alt = tr('Bilden kunde inte visas.', 'Unable to display photo.'); }
  }
}

function overlay(html) {
  const root = document.getElementById('overlay-root');
  document.body.classList.add('no-tabs');
  root.innerHTML = `<div class="overlay" role="dialog" aria-modal="true">${html}</div>`;
  return root.firstElementChild;
}
function closeOverlay() {
  document.getElementById('overlay-root').innerHTML = '';
  document.body.classList.remove('no-tabs');
}

// Include all front photos, including two shots from the same aligner.
async function sequence() {
  return (await photos.all()).filter(p=>p.angle===angle).sort((a,b)=>a.at-b.at);
}

register({
  gallery,
  zoom:async({id})=>{
    const el=overlay(`<div class="between"><button class="iconbtn" data-close aria-label="${t('Stäng')}">${icon('close')}</button><button class="pill" data-info>${tr('Detaljer','Details')}</button></div><img class="zoomed" alt="${t('Foto')}">`);
    el.querySelector('[data-close]').onclick=closeOverlay;
    el.querySelector('[data-info]').onclick=()=>{closeOverlay();actions['photo-open']({id});};
    el.querySelector('img').src=await photos.url(id);
  },
  'capture-new':()=>{ closeSheet(); actions.capture(); },
  capture: () => {
    const s = ctx.sched;
    openCapture({ idx: s.curIdx, title: t('Skena')+' '+(s.curIdx+1), onDone: () => {selected=null; ctx.render();} });
  },
  'photo-open': async ({ id }) => {
    const p = (await photos.all()).find((x) => x.id === id);
    if (!p) return;
    const url = await photos.url(id);
    openSheet(`
      <div class="between"><div><div class="title">${t`Skena ${p.idx + 1}`} · ${esc(angleLabel(p.angle))}</div>
      <div class="small muted">${esc(fmtDay(p.date))}</div></div>
      <button class="iconbtn" data-act="close-sheet" aria-label="${t('Stäng')}">${icon('close')}</button></div>
      <img src="${url}" alt="${t`Foto av skena ${p.idx + 1}`}" style="width:100%;border-radius:16px;display:block">
      <button class="btn danger block" data-act="photo-delete" data-id="${esc(id)}">${icon('trash', 18)} ${t('Ta bort fotot')}</button>`, { label: t('Foto') });
  },
  'photo-delete': async ({ id }) => {
    closeSheet();
    if (!(await confirmSheet({ title: t('Ta bort fotot?'), text: t('Det går inte att ångra.'), ok: t('Ta bort'), danger: true }))) return;
    await photos.remove(id);
    toast(t('Fotot är borttaget'));
    ctx.render();
  },
  compare: async () => {
    const list=(await photos.all()).filter(p=>p.angle===angle).sort((a,b)=>a.at-b.at);
    if(list.length<2)return;
    let a = 0, b = list.length - 1;
    const el = overlay(`
      <div class="top"><button class="iconbtn" data-x="close" aria-label="${t('Stäng')}">${icon('close')}</button>
        <button class="pill" data-crop disabled>${tr('Anpassar…','Aligning…')}</button><button class="pill" data-export disabled>${tr('Exportera','Export')}</button></div>
      <div class="compare" style="--cut:50%">
        <img class="before" alt="${t('Före')}"><img class="after" alt="${t('Efter')}"><div class="line" aria-hidden="true"><span>‹ ›</span></div>
        <span class="tag" data-x="tagA" style="left:12px"></span><span class="tag" data-x="tagB" style="right:12px"></span>
      </div>
      <div class="bottom">
        <input type="range" min="0" max="100" value="50" aria-label="${t('Dra för att jämföra')}" data-x="cut">
        <div class="grid2">
          <div class="field"><label for="cmp-a">${t('Före')}</label><select class="input" id="cmp-a">${list.map((p, i) => `<option value="${i}" ${i === a ? 'selected' : ''}>${t`Skena ${p.idx + 1}`} · ${esc(fmtShort(p.date))}</option>`).join('')}</select></div>
          <div class="field"><label for="cmp-b">${t('Efter')}</label><select class="input" id="cmp-b">${list.map((p, i) => `<option value="${i}" ${i === b ? 'selected' : ''}>${t`Skena ${p.idx + 1}`} · ${esc(fmtShort(p.date))}</option>`).join('')}</select></div>
        </div>
      </div>`);
    const toggle=el.querySelector('[data-crop]'), save=el.querySelector('[data-export]');
    let version=0, pair, aligned=true;
    const displayed=()=>pair.map(p=>aligned&&pair.every(item=>item.crop)?p.crop:p.image);
    function paint(){
      const canAlign=pair.every(p=>p.crop);
      toggle.disabled=!canAlign;
      toggle.textContent=!canAlign?tr('Originalbilder','Originals'):aligned?tr('Visa original','Show originals'):tr('Passa in','Align');
      displayed().forEach((img,i)=>{
        const target=el.querySelector(i?'.after':'.before');
        target.src=img.src || img.toDataURL('image/jpeg',.94);
        el.querySelector(i?'[data-x="tagB"]':'[data-x="tagA"]').textContent=t('Skena')+' '+(list[i?b:a].idx+1);
      });
      save.disabled=false;
    }
    const show=async()=>{
      const generation=++version;
      save.disabled=toggle.disabled=true;
      try{
        const prepared=await Promise.all([a,b].map(async i=>preparePhoto(await photos.url(list[i].id))));
        if(generation!==version || !el.isConnected)return;
        pair=prepared;
        paint();
      }catch{
        if(generation===version){
          el.querySelectorAll('.compare img').forEach(img=>img.removeAttribute('src'));
          toggle.textContent=tr('Bildfel','Image error');
        }
      }
    };
    toggle.onclick=()=>{aligned=!aligned;paint();};
    save.onclick=async()=>{
      const generation=version;
      save.disabled=true;
      try {
        const labels=[a,b].map((n,i)=>(i?t('Efter'):t('Före'))+' · '+t('Skena')+' '+(list[n].idx+1)+' · '+fmtDay(list[n].date));
        const blob=await comparisonBlob(displayed(),labels);
        if(generation===version&&el.isConnected)await shareFile('Brace-Yourself-'+todayStr()+'.jpg',blob,t('Jämför'));
      }catch{toast(tr('Kunde inte exportera bilden','Could not export image'));}
      finally{if(generation===version)save.disabled=false;}
    };
    el.querySelector('[data-x="cut"]').addEventListener('input', (e) => el.querySelector('.compare').style.setProperty('--cut', e.target.value + '%'));
    const surface = el.querySelector('.compare');
    surface.style.touchAction = 'pan-y';
    const move = e => {
      const rect = surface.getBoundingClientRect();
      const cut = Math.round(Math.max(0, Math.min(1,(e.clientX-rect.left)/rect.width))*100);
      el.querySelector('[data-x="cut"]').value = cut;
      surface.style.setProperty('--cut',cut+'%');
    };
    surface.onpointerdown = e => { surface.setPointerCapture(e.pointerId); move(e); };
    surface.onpointermove = e => { if(surface.hasPointerCapture(e.pointerId)) move(e); };
    surface.ondragstart = () => false;
    el.querySelector('#cmp-a').addEventListener('change', (e) => { a = Number(e.target.value); show(); });
    el.querySelector('#cmp-b').addEventListener('change', (e) => { b = Number(e.target.value); show(); });
    el.querySelector('[data-x="close"]').addEventListener('click', closeOverlay);
    show();
  },
  slideshow: async () => {
    const list = await sequence();
    if (!list.length) { toast(t('Inga foton att visa än')); return; }
    let i = 0, timer = null, playing = true, center=true;
    const el = overlay(`
      <div class="top"><button class="iconbtn" data-x="close" aria-label="${t('Stäng')}">${icon('close')}</button>
        <div class="title" data-x="label"></div><button class="iconbtn" data-x="film" aria-label="${t('Spara film')}">${icon('film', 20)}</button></div>
      <div class="compare slideshow-frame" data-x="img"></div>
      <div class="bottom">
        <input type="range" min="0" max="${list.length - 1}" value="0" aria-label="${t('Skena')}" data-x="pos">
        <div class="row" style="justify-content:center;gap:16px">
          <button class="pill" data-x="center" aria-pressed="true">${tr('Centrera leende','Center smile')}</button>
          <button class="btn teal" data-x="toggle" aria-label="${t('Pausa')}">${icon('pause', 18)}</button>
        </div>
      </div>`);
    const img = el.querySelector('[data-x="img"]');
    const show = async () => {
      displayPhoto(img,list[i],center);
      el.querySelector('[data-x="label"]').textContent = `${t`Skena ${list[i].idx + 1}`} · ${fmtShort(list[i].date)}`;
      el.querySelector('[data-x="pos"]').value = i;
    };
    const reduce = !allowsMotion();
    const tick = () => { i = (i + 1) % list.length; show(); };
    const toggle=el.querySelector('[data-x="toggle"]');
    const play = () => {
      clearInterval(timer);
      timer=setInterval(tick,900); playing=true;
      toggle.innerHTML=icon('pause',18);
      toggle.setAttribute('aria-label',t('Pausa'));
    };
    const stop = () => {
      clearInterval(timer); playing=false;
      toggle.innerHTML=icon('play',18);
      toggle.setAttribute('aria-label',t('Spela upp'));
    };
    el.querySelector('[data-x="center"]').onclick=e=>{
      center=!center;
      e.currentTarget.setAttribute('aria-pressed',String(center));
      show();
    };
    el.querySelector('[data-x="toggle"]').addEventListener('click', () => (playing ? stop() : play()));
    el.querySelector('[data-x="pos"]').addEventListener('input', (e) => { stop(); i = Number(e.target.value); show(); });
    el.querySelector('[data-x="close"]').addEventListener('click', () => { stop(); closeOverlay(); });
    el.querySelector('[data-x="film"]').addEventListener('click', () => { stop(); closeOverlay(); actions.film({center}); });
    show();
    if (!reduce && list.length > 1) play(); else stop();
  },
  film: ({center=true}) => {
    const panel=openSheet(`<h2 class="h2">${t('Spara film')}</h2>
      <label class="switch">${tr('Centrera leenden','Center smiles')}<input data-center type="checkbox" ${center?'checked':''}></label>
      <label class="switch">${tr('Mjuka övergångar','Crossfade')}<input data-fade type="checkbox" checked></label>
      <p class="small soft" data-film-note></p>
      <button class="btn">${t('Spara film')}</button>`);
    const crop=panel.querySelector('[data-center]');
    crop.onchange=()=>panel.querySelector('[data-film-note]').textContent=crop.checked?
      tr('Endast utsnitten runt leendena används. Originalen sparas oförändrade.','Only the smile crops are used. Originals stay unchanged.'):
      tr('Hela fotona kommer att synas i filmen.','The video will show the full photos.');
    crop.onchange();
    panel.querySelector('button').onclick=()=>{
      const fade=panel.querySelector('[data-fade]').checked;
      closeSheet();
      actions.record({fade,center:crop.checked});
    };
  },
  record: async ({fade,center}) => {
    const list=await sequence();
    if (list.length<2) { toast(tr('Välj minst två foton','Choose at least two photos')); return; }
    const can = document.createElement('canvas');
    if (!can.captureStream || !window.MediaRecorder) { toast(t('Filmen går inte att skapa på den här enheten')); return; }
    const type = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((t) => MediaRecorder.isTypeSupported?.(t));
    if (!type) { toast(t('Filmen går inte att skapa på den här enheten')); return; }
    const el = overlay(`<div class="top"><button class="iconbtn" data-cancel aria-label="${t('Avbryt')}">${icon('close')}</button><div class="title">${t('Skapar film')}</div><span style="width:44px"></span></div>
      <div class="compare" data-x="stage"></div>
      <div class="bottom"><div class="bar"><div data-x="bar" style="width:0%"></div></div><p class="small muted" style="text-align:center" data-x="txt">${t('Spelas in i realtid, vänta en stund.')}</p></div>`);
    let rec,stream,failed=false;
    const aborted=()=>!el.isConnected;
    el.querySelector('[data-cancel]').onclick=()=>{closeOverlay();if(rec?.state==='recording')rec.stop();};
    try {
      const load=async p=>{
        const src=await photos.url(p.id);
        if(!center)return photos.loadImage(src);
        const {crop}=await preparePhoto(src);
        if(!crop)throw new Error('missing-crop');
        return crop;
      };
      let current=await load(list[0]);
      if(aborted())return;
      const W=1080,H=center?660:Math.min(1920,Math.round(W*current.height/current.width/2)*2);
      can.width = W; can.height = H;
      can.style.cssText='width:100%;height:100%;object-fit:contain';
      el.querySelector('[data-x="stage"]').appendChild(can);
      const g = can.getContext('2d');
      const HOLD = 900, FADE = fade ? 350 : 0;
      const draw = (img, alpha, p) => {
        g.globalAlpha = alpha;
        const r = Math.min(W / img.width, H / img.height);
        const w = img.width * r, h = img.height * r;
        g.fillStyle='#030709';
        g.fillRect(0,0,W,H);
        g.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
        g.globalAlpha = alpha;
        g.fillStyle = 'rgba(3,7,9,.6)'; g.fillRect(24, H - 92, 650, 64);
        g.fillStyle = getComputedStyle(document.body).getPropertyValue('--green').trim() || '#00FF7B'; g.font = '600 34px Poppins, sans-serif';
        g.fillText(t`Skena ${p.idx + 1}` + " · " + fmtDay(p.date), 44, H - 48);
        g.globalAlpha = 1;
      };
      stream = can.captureStream(24);
      rec = new MediaRecorder(stream,{mimeType:type});
      const chunks=[];
      rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
      rec.onerror=()=>{failed=true;};
      const done=new Promise(resolve=>{rec.onstop=resolve;});
      draw(current,1,list[0]);
      rec.start(250);
      // Decode only the next image, keeping memory bounded on long treatments.
      for(let i=0;i<list.length;i++){
        const [next]=await Promise.all([
          i+1<list.length?load(list[i+1]):null,
          new Promise(resolve=>setTimeout(resolve,HOLD))
        ]);
        if(aborted())return;
        if(failed)throw new Error('recorder');
        if(next && fade){
          const start=performance.now();
          await new Promise(resolve=>{
            const frame=()=>{
              if(aborted())return resolve();
              const k=Math.min(1,(performance.now()-start)/FADE);
              draw(current,1,list[i]);
              draw(next,k,list[i+1]);
              if(k===1)resolve();else requestAnimationFrame(frame);
            };
            frame();
          });
        }
        if(aborted())return;
        el.querySelector('[data-x="bar"]').style.width=(i+1)*100/list.length+'%';
        if(next){current=next;draw(current,1,list[i+1]);}
      }
      rec.stop();
      await done;
      if(aborted())return;
      if(failed||!chunks.length)throw new Error('empty-video');
      const blob=new Blob(chunks,{type:type.split(';')[0]});
      closeOverlay();
      await shareFile(`Brace-Yourself-film-${todayStr()}.${type.includes('mp4') ? 'mp4' : 'webm'}`, blob, t('Film från Brace Yourself'));
    } catch (e) {
      if(aborted() && rec?.state==='recording')return;
      if(el.isConnected)closeOverlay();
      if(e.message==='missing-crop'){
        toast(tr('Ett leende kunde inte hittas. Välj hela foton för att spara filmen.','Smile not found. Use full photos to save the video.'));
      }else if (!/cancel/i.test(String(e?.message)))toast(t('Filmen kunde inte skapas'));
    } finally {
      if(rec?.state==='recording')rec.stop();
      stream?.getTracks().forEach(track=>track.stop());
    }
  },
});
