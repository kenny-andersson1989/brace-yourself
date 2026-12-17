// Mer: påminnelser, behandlingens inställningar, rapport, säkerhetskopia och om appen.

import { ctx, set, go, register } from '../core.js';
import { esc, icon, openSheet, closeSheet, toast, confirmSheet } from '../ui.js';
import { permission, requestPermission, reschedule } from '../notify.js';
import { isNative, shareFile, blobToBase64, plugin } from '../native.js';
import { buildReport } from '../report.js';
import * as photos from '../photos.js';
import * as store from '../store.js';
import { todayStr } from '../dates.js';
import { resetForm } from './setup.js';

let perm = null;

export function render() {
  const st = ctx.state;
  const s = st.settings;
  const r = s.remind;
  const sw = (key, title, sub) => `<label class="switch"><span><span class="title" style="display:block;font-size:14px">${title}</span><span class="small muted">${sub}</span></span>
    <input type="checkbox" data-remind="${key}" ${r[key] ? 'checked' : ''}></label>`;
  const permNote = !isNative()
    ? '<p class="small" style="color:var(--warn)">Påminnelser skickas bara i iPhone-appen.</p>'
    : perm && perm !== 'granted'
      ? `<div class="card tight warn"><p class="small">Påminnelser är avstängda för appen.</p><button class="btn small" data-act="perm">Slå på påminnelser</button></div>` : '';

  return `
    <header class="between"><h1 class="h2">Mer</h1></header>

    <section class="card">
      <span class="title">Påminnelser</span>
      ${permNote}
      <div>
        ${sw('change', 'Byte av skena', `Dagen innan kl 19 och samma dag kl ${esc(s.changeTime)}`)}
        ${sw('clean', 'Rengöring', `Kl ${esc(s.cleanTimes.join(' och '))}`)}
        ${sw('outTooLong', 'Skenan är ute för länge', `Efter ${s.outMinutes} minuter`)}
        ${sw('chewies', 'Tuggkuddar', `De första ${s.chewieDays} dagarna med ny skena`)}
        ${sw('appointments', 'Besök', 'Dagen innan och två timmar innan')}
        ${st.retainer ? sw('retainer', 'Retainer', `Varje kväll kl ${esc(st.retainer.time)}`) : ''}
      </div>
    </section>

    <section class="card">
      <span class="title">Tider och mål</span>
      <div class="grid2">
        <div class="field"><label for="s-change">Byte av skena</label><input class="input" type="time" id="s-change" data-setting="changeTime" value="${esc(s.changeTime)}"></div>
        <div class="field"><label for="s-goal">Bärtid, timmar</label><input class="input num" type="number" min="12" max="24" id="s-goal" data-setting="wearGoal" value="${s.wearGoal}"></div>
        <div class="field"><label for="s-c1">Rengöring morgon</label><input class="input" type="time" id="s-c1" data-clean="0" value="${esc(s.cleanTimes[0])}"></div>
        <div class="field"><label for="s-c2">Rengöring kväll</label><input class="input" type="time" id="s-c2" data-clean="1" value="${esc(s.cleanTimes[1])}"></div>
        <div class="field"><label for="s-out">Ute för länge, min</label><input class="input num" type="number" min="5" max="180" id="s-out" data-setting="outMinutes" value="${s.outMinutes}"></div>
        <div class="field"><label for="s-chew">Dagar med tuggkuddar</label><input class="input num" type="number" min="0" max="7" id="s-chew" data-setting="chewieDays" value="${s.chewieDays}"></div>
        ${st.retainer ? `<div class="field"><label for="s-ret">Retainer, tid</label><input class="input" type="time" id="s-ret" data-retainer value="${esc(st.retainer.time)}"></div>` : ''}
      </div>
    </section>

    <section class="card">
      <span class="title">Behandling</span>
      <div class="list">
        ${st.phases.map((p, i) => `<button class="item" data-act="phase-edit" data-i="${i}"><span class="badge">${icon('tooth', 18)}</span>
          <span style="flex:1"><span class="title" style="display:block;font-size:14px">${esc(p.name)}</span><span class="small muted">${p.count} skenor, ${p.interval} dagar per skena</span></span>${icon('chevron', 18)}</button>`).join('')}
      </div>
    </section>

    <section class="card">
      <span class="title">Dela och spara</span>
      <div class="list">
        <button class="item" data-act="report"><span class="badge">${icon('file', 18)}</span><span style="flex:1"><span class="title" style="display:block;font-size:14px">Rapport till tandläkaren</span><span class="small muted">PDF med schema, bärtid, anteckningar och foton</span></span>${icon('chevron', 18)}</button>
        <button class="item" data-act="backup"><span class="badge">${icon('download', 18)}</span><span style="flex:1"><span class="title" style="display:block;font-size:14px">Spara säkerhetskopia</span><span class="small muted">En fil med allt, även foton. Spara den i Filer eller iCloud.</span></span>${icon('chevron', 18)}</button>
        <label class="item" style="cursor:pointer"><span class="badge">${icon('upload', 18)}</span><span style="flex:1"><span class="title" style="display:block;font-size:14px">Läs in säkerhetskopia</span><span class="small muted">Ersätter allt som finns i appen nu</span></span>${icon('chevron', 18)}
          <input type="file" accept="application/json,.json" class="sr-only" data-restore></label>
      </div>
    </section>

    <section class="card">
      <span class="title">Om Brace Yourself</span>
      <p class="small soft">Brace Yourself hjälper dig att följa schemat för genomskinliga tandskenor. Appen ersätter inte råd från din tandläkare eller tandreglerare: följ alltid deras instruktioner.</p>
      <p class="small muted">Allt sparas bara på din telefon. Ingen inloggning, ingen spårning. Appen har ingen koppling till någon tillverkare av tandskenor.</p>
      <button class="btn danger block" data-act="reset">Radera allt och börja om</button>
    </section>`;
}

export async function mounted() {
  if (!isNative()) return;
  const p = await permission();
  if (p !== perm) { perm = p; ctx.render(); }
}

// Inställningsfält sparas när de ändras.
export function onSettingChange(el) {
  if (el.dataset.remind) {
    const k = el.dataset.remind;
    set((st) => ({ ...st, settings: { ...st.settings, remind: { ...st.settings.remind, [k]: el.checked } } }), { silent: true });
    return;
  }
  if (el.dataset.setting) {
    const k = el.dataset.setting;
    const v = el.type === 'number' ? Number(el.value) : el.value;
    if (el.type === 'number' && !(v >= Number(el.min) && v <= Number(el.max))) { toast(`Välj ett värde mellan ${el.min} och ${el.max}`); return; }
    if (!v && v !== 0) return;
    set((st) => ({ ...st, settings: { ...st.settings, [k]: v } }));
    return;
  }
  if (el.dataset.clean != null) {
    if (!el.value) return;
    set((st) => {
      const c = st.settings.cleanTimes.slice();
      c[Number(el.dataset.clean)] = el.value;
      return { ...st, settings: { ...st.settings, cleanTimes: c } };
    });
    return;
  }
  if (el.dataset.retainer != null && el.value) {
    set((st) => ({ ...st, retainer: { ...st.retainer, time: el.value } }));
  }
}

export async function onRestore(el) {
  const f = el.files?.[0];
  el.value = '';
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (!data || data.app !== 'braceyourself' || !data.state) throw new Error('fel fil');
    const ok = await confirmSheet({ title: 'Läsa in säkerhetskopian?', text: `Från ${data.savedAt?.slice(0, 10) || 'okänt datum'}, med ${data.photos?.length || 0} foton. Allt som finns i appen nu ersätts.`, ok: 'Läs in', danger: true });
    if (!ok) return;
    const rows = await Promise.all((data.photos || []).map(async ({ data: url, ...p }) => ({ ...p, blob: await (await fetch(url)).blob() })));
    await photos.importAll(rows);
    set(store.fromSaved(data.state));
    toast('Säkerhetskopian är inläst');
    go('idag');
  } catch (e) {
    console.error(e);
    toast('Filen gick inte att läsa');
  }
}

register({
  perm: async () => {
    const p = await requestPermission();
    perm = p;
    if (p === 'granted') { reschedule(ctx.state); toast('Påminnelser är påslagna'); }
    else {
      toast('Slå på notiser för Brace Yourself i iPhonens Inställningar');
      try { await plugin('App')?.openUrl?.({ url: 'app-settings:' }); } catch { /* finns inte alltid */ }
    }
    ctx.render();
  },
  'phase-edit': ({ i }) => {
    const p = ctx.state.phases[Number(i)];
    openSheet(`
      <h2 class="h2">${esc(p.name)}</h2>
      <div class="field"><label for="pe-name">Namn</label><input class="input" id="pe-name" value="${esc(p.name)}"></div>
      <div class="grid2">
        <div class="field"><label for="pe-count">Antal skenor</label><input class="input num" type="number" id="pe-count" min="1" value="${p.count}"></div>
        <div class="field"><label for="pe-int">Dagar per skena</label><input class="input num" type="number" id="pe-int" min="1" value="${p.interval}"></div>
      </div>
      <p class="small muted">Ändrar du dagar per skena räknas alla kommande byten om. Skenor du redan använt påverkas inte.</p>
      <button class="btn block" data-act="phase-update" data-i="${i}">Spara</button>
      ${ctx.state.phases.length > 1 && Number(i) > 0 ? `<button class="btn danger block" data-act="phase-remove" data-i="${i}">Ta bort omgången</button>` : ''}`, { label: p.name });
  },
  'phase-update': ({ i }) => {
    const name = document.getElementById('pe-name').value.trim();
    const count = Number(document.getElementById('pe-count').value);
    const interval = Number(document.getElementById('pe-int').value);
    if (!(count >= 1 && interval >= 1)) { toast('Kontrollera siffrorna'); return; }
    const before = ctx.state.phases.slice(0, Number(i)).reduce((n, p) => n + p.count, 0);
    const curIdx = ctx.sched?.curIdx ?? 0;
    if (before + count <= curIdx) { toast(`Du använder redan skena ${curIdx + 1}`); return; }
    set((st) => ({ ...st, phases: st.phases.map((p, j) => (j === Number(i) ? { ...p, name: name || p.name, count, interval } : p)) }));
    closeSheet();
    toast('Sparat');
  },
  'phase-remove': async ({ i }) => {
    closeSheet();
    const before = ctx.state.phases.slice(0, Number(i)).reduce((n, p) => n + p.count, 0);
    if ((ctx.sched?.curIdx ?? 0) >= before) { toast('Du använder redan en skena i den här omgången'); return; }
    if (!(await confirmSheet({ title: 'Ta bort omgången?', ok: 'Ta bort', danger: true }))) return;
    set((st) => ({ ...st, phases: st.phases.filter((_, j) => j !== Number(i)) }));
  },
  report: async () => {
    if (!window.jspdf) { toast('Rapporten laddas, försök igen om en stund'); return; }
    toast('Skapar rapporten…');
    try {
      const blob = await buildReport(ctx.state);
      await shareFile(`Brace-Yourself-rapport-${todayStr()}.pdf`, blob, 'Rapport från Brace Yourself');
    } catch (e) {
      console.error(e);
      if (!/cancel/i.test(String(e?.message))) toast('Rapporten kunde inte skapas');
    }
  },
  backup: async () => {
    toast('Packar säkerhetskopian…');
    try {
      const rows = await photos.exportAll();
      const list = await Promise.all(rows.map(async ({ blob, ...r }) => ({ ...r, data: 'data:image/jpeg;base64,' + (await blobToBase64(blob)) })));
      const json = JSON.stringify({ app: 'braceyourself', version: 1, savedAt: new Date().toISOString(), state: ctx.state, photos: list });
      await shareFile(`Brace-Yourself-sakerhetskopia-${todayStr()}.json`, new Blob([json], { type: 'application/json' }), 'Säkerhetskopia från Brace Yourself');
    } catch (e) {
      console.error(e);
      if (!/cancel/i.test(String(e?.message))) toast('Säkerhetskopian kunde inte sparas');
    }
  },
  reset: async () => {
    const ok = await confirmSheet({ title: 'Radera allt?', text: 'Schema, bärtid, anteckningar och alla foton tas bort från telefonen. Det går inte att ångra.', ok: 'Radera allt', danger: true });
    if (!ok) return;
    await photos.clearAll();
    store.clear();
    resetForm();
    set(store.defaults());
    ctx.tab = 'idag';
    ctx.render({ scrollTop: true });
  },
});
