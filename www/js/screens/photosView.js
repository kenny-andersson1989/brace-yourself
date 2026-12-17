// Foton: alla bilder per vinkel, jämförelse före/efter och bildspel genom hela behandlingen.

import { ctx, register } from '../core.js';
import { ANGLES } from '../store.js';
import * as photos from '../photos.js';
import { esc, icon, openSheet, closeSheet, confirmSheet, toast } from '../ui.js';
import { fmtShort, fmtDay } from '../dates.js';
import { openCapture } from '../capture.js';

let angle = 'front';

export function render() {
  const s = ctx.sched;
  if (!s) return '';
  return `
    <header class="between"><h1 class="h2">Foton</h1></header>
    <h2 class="lead" style="font-size:22px">Ta foton när du <b>byter skena</b>, så ser du <b>hur tänderna flyttar sig</b>.</h2>
    <button class="btn block" data-act="capture">${icon('camera', 18)} Ta foton av skena ${s.curIdx + 1}</button>
    <div class="angles" role="group" aria-label="Vinkel">
      ${ANGLES.map((a) => `<button aria-pressed="${a.id === angle}" data-act="angle" data-id="${a.id}">${a.label}</button>`).join('')}
    </div>
    <div class="grid2">
      <button class="btn ghost small" data-act="compare">${icon('compare', 16)} Jämför</button>
      <button class="btn ghost small" data-act="slideshow">${icon('play', 16)} Spela upp</button>
    </div>
    <div id="photo-grid" class="photos" aria-live="polite"></div>
    <p class="small muted" style="padding:0 4px">Bilderna sparas bara på din telefon.</p>`;
}

export async function mounted() {
  const grid = document.getElementById('photo-grid');
  if (!grid) return;
  const list = (await photos.all()).filter((p) => p.angle === angle);
  if (!list.length) {
    grid.outerHTML = `<section id="photo-grid" class="card tight" style="align-items:center;text-align:center;padding:28px 18px">
      <span class="badge">${icon('camera', 18)}</span>
      <p class="soft">Inga foton ${ANGLES.find((a) => a.id === angle).label.toLowerCase()} än.</p></section>`;
    return;
  }
  grid.innerHTML = list.map((p) => `<button data-act="photo-open" data-id="${p.id}" aria-label="Skena ${p.idx + 1}, ${esc(fmtDay(p.date))}"><img alt="" data-src="${p.id}"><span>Skena ${p.idx + 1}</span></button>`).join('');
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
  // Senaste fotot per skena för vald vinkel.
  const m = new Map();
  for (const p of (await photos.all()).filter((x) => x.angle === angle)) m.set(p.idx, p);
  return [...m.values()].sort((a, b) => a.idx - b.idx);
}

register({
  capture: () => {
    const s = ctx.sched;
    openCapture({ idx: s.curIdx, title: `Foton av skena ${s.curIdx + 1}`, startAngle: angle, onDone: () => ctx.render() });
  },
  angle: ({ id }) => { angle = id; ctx.render(); },
  'photo-open': async ({ id }) => {
    const p = (await photos.all()).find((x) => x.id === id);
    if (!p) return;
    const url = await photos.url(id);
    openSheet(`
      <div class="between"><div><div class="title">Skena ${p.idx + 1} · ${esc(ANGLES.find((a) => a.id === p.angle)?.label || '')}</div>
      <div class="small muted">${esc(fmtDay(p.date))}</div></div>
      <button class="iconbtn" data-act="close-sheet" aria-label="Stäng">${icon('close')}</button></div>
      <img src="${url}" alt="Foto av skena ${p.idx + 1}" style="width:100%;border-radius:16px;display:block">
      <button class="btn danger block" data-act="photo-delete" data-id="${id}">${icon('trash', 18)} Ta bort fotot</button>`, { label: 'Foto' });
  },
  'photo-delete': async ({ id }) => {
    closeSheet();
    if (!(await confirmSheet({ title: 'Ta bort fotot?', text: 'Det går inte att ångra.', ok: 'Ta bort', danger: true }))) return;
    await photos.remove(id);
    toast('Fotot är borttaget');
    ctx.render();
  },
  compare: async () => {
    const list = await byAligner();
    if (list.length < 2) { toast('Du behöver foton från minst två skenor'); return; }
    let a = 0, b = list.length - 1;
    const el = overlay(`
      <div class="top"><button class="iconbtn" data-x="close" aria-label="Stäng">${icon('close')}</button>
        <div class="title">Jämför ${esc(ANGLES.find((x) => x.id === angle).label.toLowerCase())}</div><span style="width:44px"></span></div>
      <div class="compare" style="--cut:50%">
        <img class="before" alt="Före"><img class="after" alt="Efter"><div class="line"></div>
        <span class="tag" data-x="tagA" style="left:12px"></span><span class="tag" data-x="tagB" style="right:12px"></span>
      </div>
      <div class="bottom">
        <input type="range" min="0" max="100" value="50" aria-label="Dra för att jämföra" data-x="cut">
        <div class="grid2">
          <div class="field"><label for="cmp-a">Före</label><select class="input" id="cmp-a">${list.map((p, i) => `<option value="${i}" ${i === a ? 'selected' : ''}>Skena ${p.idx + 1} · ${esc(fmtShort(p.date))}</option>`).join('')}</select></div>
          <div class="field"><label for="cmp-b">Efter</label><select class="input" id="cmp-b">${list.map((p, i) => `<option value="${i}" ${i === b ? 'selected' : ''}>Skena ${p.idx + 1} · ${esc(fmtShort(p.date))}</option>`).join('')}</select></div>
        </div>
      </div>`);
    const show = async () => {
      el.querySelector('.before').src = await photos.url(list[a].id);
      el.querySelector('.after').src = await photos.url(list[b].id);
      el.querySelector('[data-x="tagA"]').textContent = `Skena ${list[a].idx + 1}`;
      el.querySelector('[data-x="tagB"]').textContent = `Skena ${list[b].idx + 1}`;
    };
    el.querySelector('[data-x="cut"]').addEventListener('input', (e) => el.querySelector('.compare').style.setProperty('--cut', e.target.value + '%'));
    el.querySelector('#cmp-a').addEventListener('change', (e) => { a = Number(e.target.value); show(); });
    el.querySelector('#cmp-b').addEventListener('change', (e) => { b = Number(e.target.value); show(); });
    el.querySelector('[data-x="close"]').addEventListener('click', closeOverlay);
    show();
  },
  slideshow: async () => {
    const list = await byAligner();
    if (!list.length) { toast('Inga foton att visa än'); return; }
    let i = 0, timer = null, playing = true;
    const el = overlay(`
      <div class="top"><button class="iconbtn" data-x="close" aria-label="Stäng">${icon('close')}</button>
        <div class="title" data-x="label"></div><span style="width:44px"></span></div>
      <div class="compare"><img alt="" data-x="img"></div>
      <div class="bottom">
        <input type="range" min="0" max="${list.length - 1}" value="0" aria-label="Skena" data-x="pos">
        <div class="row" style="justify-content:center;gap:16px">
          <button class="btn teal" data-x="toggle" aria-label="Pausa">${icon('pause', 18)}</button>
        </div>
      </div>`);
    const img = el.querySelector('[data-x="img"]');
    const show = async () => {
      img.src = await photos.url(list[i].id);
      el.querySelector('[data-x="label"]').textContent = `Skena ${list[i].idx + 1} · ${fmtShort(list[i].date)}`;
      el.querySelector('[data-x="pos"]').value = i;
    };
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tick = () => { i = (i + 1) % list.length; show(); };
    const play = () => { stop(); timer = setInterval(tick, 700); playing = true; el.querySelector('[data-x="toggle"]').innerHTML = icon('pause', 18); };
    const stop = () => { clearInterval(timer); timer = null; playing = false; el.querySelector('[data-x="toggle"]').innerHTML = icon('play', 18); };
    el.querySelector('[data-x="toggle"]').addEventListener('click', () => (playing ? stop() : play()));
    el.querySelector('[data-x="pos"]').addEventListener('input', (e) => { stop(); i = Number(e.target.value); show(); });
    el.querySelector('[data-x="close"]').addEventListener('click', () => { stop(); closeOverlay(); });
    show();
    if (!reduce && list.length > 1) play(); else stop();
  },
});
