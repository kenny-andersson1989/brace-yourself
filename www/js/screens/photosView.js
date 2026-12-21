import { tr } from '../changes.js';
// Foton: frontbilder och galleri med tidigare vinklar, jämförelse före/efter och bildspel genom hela behandlingen.

import { ctx, register, actions } from '../core.js';
import * as photos from '../photos.js';
import { esc, icon, openSheet, closeSheet, confirmSheet, toast } from '../ui.js';
import { fmtShort, fmtDay } from '../dates.js';
import { openCapture, angleLabel } from '../capture.js';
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
    <header class="top-bar"><h1 class="h2">${t('Foton')}</h1>
      <button class="pill" data-act="photo-guide">${tr('Fototips','Tips')}</button>
      <button class="iconbtn" data-act="gallery" aria-label="${tr('Galleri','Gallery')}">${icon('grid',20)}</button></header>
    <div id="viewer" aria-live="polite"></div>
    <div class="grid2 hidden" data-compare-tools>
      <button class="btn ghost small" data-act="compare">${icon('compare', 16)} ${t('Jämför')}</button>
      <button class="btn ghost small" data-act="slideshow">${icon('play', 16)} ${t('Spela upp')}</button>
    </div>
    <button class="btn block" data-act="capture">${icon('camera',18)} ${t('Ta foto')} · ${t('Skena')} ${s.curIdx+1}</button>`;
}

export async function mounted() {
  const box=document.getElementById('viewer');
  const all=await photos.all();
  if(!box?.isConnected)return;
  const list=all.filter(p=>p.angle===angle);
  document.querySelector('[data-compare-tools]').classList.toggle('hidden',new Set(list.map(p=>p.idx)).size<2);
  if(!list.length){
    box.innerHTML=`<div class="empty">${smileIcon()}<b>${tr('Ditt första leende','Your first smile')}</b>
      <p class="small soft">${tr('Titta rakt fram och visa båda tandraderna. Guiden i kameran hjälper dig.','Look straight ahead and smile to show both rows of teeth.')}</p></div>`;
    return;
  }
  let index=list.findIndex(p=>p.id===selected);
  if(index<0)index=list.length-1;
  function show(i){
    if(i<0||i>=list.length)return;
    const p=list[index=i];
    selected=p.id;
    box.innerHTML=`<button class="focus-photo" data-act="zoom" data-id="${esc(p.id)}"><img alt="${t('Foto')}" data-src="${esc(p.id)}"></button>
      <div class="between"><button class="iconbtn" data-step="-1" ${i?'':'disabled'} aria-label="${tr('Föregående','Previous')}">‹</button>
      <span>${t('Skena')} ${p.idx+1} · ${fmtDay(p.date)}</span>
      <button class="iconbtn" data-step="1" ${i===list.length-1?'disabled':''} aria-label="${tr('Nästa','Next')}">›</button></div>
      <div class="strip">${list.slice(Math.max(0,i-2),i+3).map(x=>`<button data-index="${list.indexOf(x)}" aria-label="${t('Skena')} ${x.idx+1}" aria-pressed="${x===p}"><img alt="" data-src="${esc(x.id)}"></button>`).join('')}</div>`;
    box.querySelectorAll('img').forEach(async img=>img.src=await photos.url(img.dataset.src));
    box.querySelectorAll('[data-step]').forEach(btn=>btn.onclick=()=>show(index+Number(btn.dataset.step)));
    box.querySelectorAll('[data-index]').forEach(btn=>btn.onclick=()=>show(Number(btn.dataset.index)));
  }
  let start;
  box.ontouchstart=e=>start=e.touches[0];
  box.ontouchend=e=>{
    const end=e.changedTouches[0], dx=end.clientX-start.clientX;
    if(Math.abs(dx)>45 && Math.abs(dx)>Math.abs(end.clientY-start.clientY))show(index-Math.sign(dx));
  };
  show(index);
}

async function gallery(){
  const panel=openSheet(`<h2 class="h2">${tr('Galleri','Gallery')}</h2><div class="photos"></div>`);
  const grid=panel.querySelector('.photos');
  const list = await photos.all();
  if (!list.length) {
    grid.outerHTML = `<section id="photo-grid" class="card tight" style="align-items:center;text-align:center;padding:28px 18px">
      <span class="badge">${icon('camera', 18)}</span>
      <p class="soft">${t`Inga foton ${angleLabel(angle).toLowerCase()} än.`}</p></section>`;
    return;
  }
  grid.innerHTML = list.map((p) => `<button data-act="photo-open" data-id="${esc(p.id)}" aria-label="${t`Skena ${p.idx + 1}`}, ${esc(fmtDay(p.date))}"><img alt="" data-src="${esc(p.id)}"><span>${t`Skena ${p.idx + 1}`} · ${esc(angleLabel(p.angle))}</span></button>`).join('');
  for (const img of grid.querySelectorAll('img[data-src]')) {
    img.src = await photos.url(img.dataset.src);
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

async function byAligner() {
  // Senaste frontfotot per skena.
  const m = new Map();
  for (const p of (await photos.all()).filter((x) => x.angle === angle)) m.set(p.idx, p);
  return [...m.values()].sort((a, b) => a.idx - b.idx);
}

register({
  gallery,
  zoom:async({id})=>{
    const el=overlay(`<div class="between"><button class="iconbtn" data-close aria-label="${t('Stäng')}">${icon('close')}</button><button class="pill" data-info>${tr('Detaljer','Details')}</button></div><img class="zoomed" alt="${t('Foto')}">`);
    el.querySelector('[data-close]').onclick=closeOverlay;
    el.querySelector('[data-info]').onclick=()=>{closeOverlay();actions['photo-open']({id});};
    el.querySelector('img').src=await photos.url(id);
  },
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
    const list = await byAligner();
    if (list.length < 2) { toast(t('Du behöver foton från minst två skenor')); return; }
    let a = 0, b = list.length - 1;
    const el = overlay(`
      <div class="top"><button class="iconbtn" data-x="close" aria-label="${t('Stäng')}">${icon('close')}</button>
        <div class="title">${t`Jämför ${esc(angleLabel(angle).toLowerCase())}`}</div><span style="width:44px"></span></div>
      <div class="compare" style="--cut:50%">
        <img class="before" alt="${t('Före')}"><img class="after" alt="${t('Efter')}"><div class="line"></div>
        <span class="tag" data-x="tagA" style="left:12px"></span><span class="tag" data-x="tagB" style="right:12px"></span>
      </div>
      <div class="bottom">
        <input type="range" min="0" max="100" value="50" aria-label="${t('Dra för att jämföra')}" data-x="cut">
        <div class="grid2">
          <div class="field"><label for="cmp-a">${t('Före')}</label><select class="input" id="cmp-a">${list.map((p, i) => `<option value="${i}" ${i === a ? 'selected' : ''}>${t`Skena ${p.idx + 1}`} · ${esc(fmtShort(p.date))}</option>`).join('')}</select></div>
          <div class="field"><label for="cmp-b">${t('Efter')}</label><select class="input" id="cmp-b">${list.map((p, i) => `<option value="${i}" ${i === b ? 'selected' : ''}>${t`Skena ${p.idx + 1}`} · ${esc(fmtShort(p.date))}</option>`).join('')}</select></div>
        </div>
      </div>`);
    const show = async () => {
      el.querySelector('.before').src = await photos.url(list[a].id);
      el.querySelector('.after').src = await photos.url(list[b].id);
      el.querySelector('[data-x="tagA"]').textContent = t`Skena ${list[a].idx + 1}`;
      el.querySelector('[data-x="tagB"]').textContent = t`Skena ${list[b].idx + 1}`;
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
    const list = await byAligner();
    if (!list.length) { toast(t('Inga foton att visa än')); return; }
    let i = 0, timer = null, playing = true;
    const el = overlay(`
      <div class="top"><button class="iconbtn" data-x="close" aria-label="${t('Stäng')}">${icon('close')}</button>
        <div class="title" data-x="label"></div><button class="iconbtn" data-x="film" aria-label="${t('Spara film')}">${icon('film', 20)}</button></div>
      <div class="compare"><img alt="" data-x="img"></div>
      <div class="bottom">
        <input type="range" min="0" max="${list.length - 1}" value="0" aria-label="${t('Skena')}" data-x="pos">
        <div class="row" style="justify-content:center;gap:16px">
          <button class="btn teal" data-x="toggle" aria-label="${t('Pausa')}">${icon('pause', 18)}</button>
        </div>
      </div>`);
    const img = el.querySelector('[data-x="img"]');
    const show = async () => {
      img.src = await photos.url(list[i].id);
      el.querySelector('[data-x="label"]').textContent = `${t`Skena ${list[i].idx + 1}`} · ${fmtShort(list[i].date)}`;
      el.querySelector('[data-x="pos"]').value = i;
    };
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tick = () => { i = (i + 1) % list.length; show(); };
    const play = () => { stop(); timer = setInterval(tick, 700); playing = true; el.querySelector('[data-x="toggle"]').innerHTML = icon('pause', 18); };
    const stop = () => { clearInterval(timer); timer = null; playing = false; el.querySelector('[data-x="toggle"]').innerHTML = icon('play', 18); };
    el.querySelector('[data-x="toggle"]').addEventListener('click', () => (playing ? stop() : play()));
    el.querySelector('[data-x="pos"]').addEventListener('input', (e) => { stop(); i = Number(e.target.value); show(); });
    el.querySelector('[data-x="close"]').addEventListener('click', () => { stop(); closeOverlay(); });
    el.querySelector('[data-x="film"]').addEventListener('click', () => { stop(); closeOverlay(); actions.film(); });
    show();
    if (!reduce && list.length > 1) play(); else stop();
  },
  film: () => {
    const panel=openSheet(`<h2 class="h2">${t('Spara film')}</h2>
      <label class="switch">${tr('Mjuka övergångar','Crossfade')}<input type="checkbox" checked></label>
      <button class="btn">${t('Spara film')}</button>`);
    panel.querySelector('button').onclick=()=>{closeSheet();actions.record({fade:panel.querySelector('input').checked});};
  },
  record: async ({fade}) => {
    const list = await byAligner();
    if (list.length < 2) { toast(t('Det behövs foton av minst två skenor')); return; }
    const can = document.createElement('canvas');
    if (!can.captureStream || !window.MediaRecorder) { toast(t('Filmen går inte att skapa på den här enheten')); return; }
    const type = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((t) => MediaRecorder.isTypeSupported?.(t));
    if (!type) { toast(t('Filmen går inte att skapa på den här enheten')); return; }
    const el = overlay(`<div class="top"><span style="width:44px"></span><div class="title">${t('Skapar film')}</div><span style="width:44px"></span></div>
      <div class="compare" data-x="stage"></div>
      <div class="bottom"><div class="bar"><div data-x="bar" style="width:0%"></div></div><p class="small muted" style="text-align:center" data-x="txt">${t('Spelas in i realtid, vänta en stund.')}</p></div>`);
    try {
      const imgs = [];
      for (const p of list) imgs.push(await loadImg(await photos.url(p.id)));
      const W = 1080, H = Math.round(W * (imgs[0].naturalHeight / imgs[0].naturalWidth || 0.75) / 2) * 2;
      can.width = W; can.height = H;
      can.style.cssText = 'width:100%;height:auto;border-radius:16px';
      el.querySelector('[data-x="stage"]').appendChild(can);
      const g = can.getContext('2d');
      const HOLD = 900, FADE = fade ? 350 : 0, per = HOLD + FADE;
      const draw = (img, alpha, p) => {
        g.globalAlpha = alpha;
        const r = Math.max(W / img.naturalWidth, H / img.naturalHeight);
        const w = img.naturalWidth * r, h = img.naturalHeight * r;
        g.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
        g.globalAlpha = alpha;
        g.fillStyle = 'rgba(3,7,9,.6)'; g.fillRect(24, H - 92, 650, 64);
        g.fillStyle = getComputedStyle(document.body).getPropertyValue('--green').trim() || '#00FF7B'; g.font = '600 34px Poppins, sans-serif';
        g.fillText(t`Skena ${p.idx + 1}` + " · " + fmtDay(p.date), 44, H - 48);
        g.globalAlpha = 1;
      };
      const stream = can.captureStream(30);
      const rec = new MediaRecorder(stream, { mimeType: type });
      const chunks = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      const done = new Promise((r) => { rec.onstop = r; });
      draw(imgs[0], 1, list[0]);
      rec.start(250);
      const total = per * imgs.length + 600;
      const t0 = performance.now();
      await new Promise((resolve) => {
        const frame = () => {
          const t = performance.now() - t0;
          const i = Math.min(imgs.length - 1, Math.floor(t / per));
          const k = t - i * per;
          g.fillStyle = '#030709'; g.fillRect(0, 0, W, H);
          draw(imgs[i], 1, list[i]);
          if (fade && k > HOLD && i + 1 < imgs.length) draw(imgs[i + 1], (k - HOLD) / FADE, list[i + 1]);
          el.querySelector('[data-x="bar"]').style.width = `${Math.min(100, (t / total) * 100).toFixed(0)}%`;
          if (t < total) requestAnimationFrame(frame); else resolve();
        };
        requestAnimationFrame(frame);
      });
      rec.stop();
      await done;
      const blob = new Blob(chunks, { type: type.split(';')[0] });
      closeOverlay();
      await shareFile(`Brace-Yourself-film-${todayStr()}.${type.includes('mp4') ? 'mp4' : 'webm'}`, blob, t('Film från Brace Yourself'));
    } catch (e) {
      console.error(e);
      closeOverlay();
      if (!/cancel/i.test(String(e?.message))) toast(t('Filmen kunde inte skapas'));
    }
  },
});

const loadImg = (src) => new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = src; });
