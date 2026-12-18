// Kameran för fotodagboken. Visar förra fotot av samma vinkel som en svag spökbild,
// så att vinkel och avstånd blir lika varje gång. Går igenom vinklarna i tur och ordning.

import { ANGLES } from './store.js';
import * as photos from './photos.js';
import { icon, esc, toast, openSheet, closeSheet } from './ui.js';
import { ctx, set, register } from './core.js';
import { todayStr } from './dates.js';
import { haptic } from './native.js';
import { t } from './i18n.js';

// Vinklarnas namn sparas på svenska i ANGLES och översätts när de visas.
export const angleLabel = (id) => t(ANGLES.find((a) => a.id === id)?.label || '');

const TIPS = [
  ['bulb', 'Bra ljus', 'Stå vänd mot ett fönster eller tänd en lampa framför dig. Undvik blixt, den ger reflexer.'],
  ['camera', 'Samma avstånd varje gång', 'Håll telefonen en armlängd bort och i höjd med munnen. Spökbilden av förra fotot hjälper dig att hamna rätt.'],
  ['tooth', 'Skenan ute', 'Ta ut skenan innan du fotograferar, så syns tänderna och inte skenan.'],
  ['grid', 'Fem vinklar', 'Framifrån, från båda sidorna och uppifrån och nerifrån. Hoppa gärna över de som är svåra, framifrån räcker långt.'],
];

export function photoGuide(onStart) {
  openSheet(`
    <h2 class="h2">${t('Så blir fotona bra')}</h2>
    <div class="list">${TIPS.map(([ic, title, d]) => `<div class="item" style="cursor:default"><span class="badge">${icon(ic, 18)}</span><span style="flex:1"><span class="title" style="display:block;font-size:14px">${t(title)}</span><span class="small muted">${t(d)}</span></span></div>`).join('')}</div>
    <p class="small muted">${t('Tips: en munvinkelhållare från apoteket gör att tänderna syns bättre.')}</p>
    ${onStart ? `<button class="btn block" data-act="guide-start">${t('Ta foton')}</button>` : `<button class="btn block" data-act="close-sheet">${t('Uppfattat')}</button>`}`, { label: t('Fototips') });
  pendingStart = onStart || null;
}
let pendingStart = null;
register({
  'guide-start': () => { closeSheet(); const f = pendingStart; pendingStart = null; f?.(); },
  'photo-guide': () => photoGuide(),
});

// Första gången visas tipsen innan kameran öppnas.
export function openCapture(opts) {
  if (ctx.state.seen?.photoGuide) { startCapture(opts); return; }
  set((st) => ({ ...st, seen: { ...(st.seen || {}), photoGuide: true } }), { silent: true });
  photoGuide(() => startCapture(opts));
}

function startCapture({ idx, title, onDone, startAngle }) {
  const root = document.getElementById('overlay-root');
  document.body.classList.add('no-tabs');
  let angleI = Math.max(0, ANGLES.findIndex((a) => a.id === startAngle));
  let stream = null;
  let facing = 'user';
  let ghostOn = true;
  let ghostOpacity = 0.35;
  let saved = 0;
  let taken = new Set();
  let preview = null; // { blob, url }

  root.innerHTML = `
    <div class="overlay" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="top">
        <button class="iconbtn" data-c="close" aria-label="${t('Stäng')}">${icon('close')}</button>
        <div style="text-align:center;min-width:0"><div class="title">${esc(title)}</div><div class="small muted" data-c="hint"></div></div>
        <button class="iconbtn" data-c="flip" aria-label="${t('Byt kamera')}">${icon('flip')}</button>
      </div>
      <div class="stage">
        <video playsinline autoplay muted></video>
        <img class="ghost hidden" alt="">
        <img class="shot hidden" alt="${t('Fotot du just tog')}">
        <div class="guide"></div>
        <div data-c="nocam" class="hidden" style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center">
          <span class="soft">${t('Kameran kunde inte startas här. Välj eller ta en bild med telefonens kamera i stället.')}</span>
          <label class="btn">${icon('camera', 18)} ${t('Välj bild')}<input type="file" accept="image/*" capture="user" class="sr-only" data-c="file"></label>
        </div>
      </div>
      <div class="bottom">
        <div class="angles" role="group" aria-label="${t('Vinkel')}"></div>
        <div data-c="ghostrow" class="row" style="gap:10px">
          <button class="pill" data-c="ghost" aria-pressed="true">${icon('ghost', 16)} ${t('Spökbild')}</button>
          <input type="range" min="10" max="70" value="35" aria-label="${t('Spökbildens styrka')}" data-c="opacity" style="flex:1">
        </div>
        <div class="between" data-c="shootrow">
          <button class="btn ghost small" data-c="skip">${t('Hoppa över')}</button>
          <button class="shutter" data-c="shoot" aria-label="${t('Ta foto')}"></button>
          <button class="btn ghost small" data-c="done">${t('Klar')}</button>
        </div>
        <div class="grid2 hidden" data-c="reviewrow">
          <button class="btn ghost" data-c="retake">${t('Ta om')}</button>
          <button class="btn" data-c="use">${icon('check', 18, 2)} ${t('Använd')}</button>
        </div>
      </div>
    </div>`;

  const $ = (sel) => root.querySelector(sel);
  const video = $('video');
  const ghost = $('.ghost');
  const shot = $('.shot');

  async function startCamera() {
    stopCamera();
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
      video.srcObject = stream;
      video.classList.toggle('mirror', facing === 'user');
      $('[data-c="nocam"]').classList.add('hidden');
    } catch (e) {
      console.warn('Kamera', e);
      $('[data-c="nocam"]').classList.remove('hidden');
      $('[data-c="shoot"]').disabled = true;
    }
  }
  function stopCamera() {
    stream?.getTracks().forEach((tr) => tr.stop());
    stream = null;
  }

  function drawAngles() {
    $('.angles').innerHTML = ANGLES.map((a, i) => `<button aria-pressed="${i === angleI}" data-angle="${i}">${taken.has(a.id) ? icon('check', 14, 2.4) : ''}${angleLabel(a.id)}</button>`).join('');
    $('.angles [aria-pressed="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }

  async function loadGhost() {
    const a = ANGLES[angleI];
    const prev = await photos.previous(a.id, idx);
    $('[data-c="hint"]').textContent = prev ? t('Passa in tänderna mot spökbilden') : t`${angleLabel(a.id)}: första fotot av den här vinkeln`;
    $('[data-c="ghostrow"]').classList.toggle('hidden', !prev);
    if (prev) {
      ghost.src = await photos.url(prev.id);
      ghost.classList.toggle('hidden', !ghostOn);
      ghost.style.opacity = ghostOpacity;
    } else {
      ghost.removeAttribute('src');
      ghost.classList.add('hidden');
    }
  }

  function review(blob) {
    preview = { blob, url: URL.createObjectURL(blob) };
    shot.src = preview.url;
    shot.classList.remove('hidden');
    $('[data-c="shootrow"]').classList.add('hidden');
    $('[data-c="reviewrow"]').classList.remove('hidden');
  }
  function endReview() {
    if (preview) URL.revokeObjectURL(preview.url);
    preview = null;
    shot.classList.add('hidden');
    $('[data-c="shootrow"]').classList.remove('hidden');
    $('[data-c="reviewrow"]').classList.add('hidden');
  }

  async function shoot() {
    if (!stream || !video.videoWidth) return;
    haptic('MEDIUM');
    const c = document.createElement('canvas');
    c.width = video.videoWidth; c.height = video.videoHeight;
    const g = c.getContext('2d');
    // Spara som det syns på skärmen (spegelvänt för selfiekameran), så att jämförelser blir rätt.
    if (facing === 'user') { g.translate(c.width, 0); g.scale(-1, 1); }
    g.drawImage(video, 0, 0);
    review(await photos.shrink(c));
  }

  async function useShot() {
    const a = ANGLES[angleI];
    await photos.add({ idx, angle: a.id, blob: preview.blob, date: todayStr() });
    saved++;
    taken.add(a.id);
    endReview();
    const next = ANGLES.findIndex((x, i) => i > angleI && !taken.has(x.id));
    if (next === -1) { finish(); return; }
    angleI = next;
    drawAngles();
    loadGhost();
  }

  function finish() {
    stopCamera();
    root.innerHTML = '';
    document.body.classList.remove('no-tabs');
    if (saved) toast(`${saved} ${saved === 1 ? 'foto sparat' : 'foton sparade'}`);
    onDone?.(saved);
  }

  root.querySelector('.overlay').addEventListener('click', async (e) => {
    const angleBtn = e.target.closest('[data-angle]');
    if (angleBtn) { angleI = Number(angleBtn.dataset.angle); endReview(); drawAngles(); loadGhost(); return; }
    const c = e.target.closest('[data-c]')?.dataset.c;
    if (c === 'close' || c === 'done') finish();
    if (c === 'flip') { facing = facing === 'user' ? 'environment' : 'user'; startCamera(); }
    if (c === 'shoot') shoot();
    if (c === 'retake') endReview();
    if (c === 'use') useShot();
    if (c === 'skip') {
      angleI = (angleI + 1) % ANGLES.length;
      drawAngles(); loadGhost();
    }
    if (c === 'ghost') {
      ghostOn = !ghostOn;
      e.target.closest('[data-c]').setAttribute('aria-pressed', ghostOn);
      ghost.classList.toggle('hidden', !ghostOn || !ghost.getAttribute('src'));
    }
  });
  $('[data-c="opacity"]').addEventListener('input', (e) => { ghostOpacity = e.target.value / 100; ghost.style.opacity = ghostOpacity; });
  $('[data-c="file"]').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const img = await photos.loadImage(URL.createObjectURL(f));
    review(await photos.shrink(img));
    e.target.value = '';
  });

  drawAngles();
  loadGhost();
  startCamera();
}
