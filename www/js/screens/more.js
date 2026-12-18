// Mer: bärtidsmål, påminnelser med sina tider, rapport, säkerhetskopia och om appen.

import { ctx, set, go, register } from '../core.js';
import { esc, icon, openSheet, closeSheet, toast, confirmSheet } from '../ui.js';
import { permission, requestPermission, reschedule } from '../notify.js';
import { isNative, shareFile, blobToBase64, plugin } from '../native.js';
import { buildReport } from '../report.js';
import * as photos from '../photos.js';
import * as store from '../store.js';
import { todayStr } from '../dates.js';
import { resetForm } from './setup.js';
import { syncCalendar, removeCalendar } from '../device.js';

let perm = null;

export function render() {
  const st = ctx.state;
  const s = st.settings;
  const r = s.remind;
  // Varje påminnelse visas med sina egna tider, så att allt om den finns på ett ställe.
  const sw = (key, title, sub, fields = '') => `<div class="rem">
    <label class="switch"><span><span class="title" style="display:block;font-size:14px">${title}</span><span class="small muted">${sub}</span></span>
    <input type="checkbox" data-remind="${key}" ${r[key] ? 'checked' : ''}></label>
    ${fields && r[key] ? `<div class="grid2">${fields}</div>` : ''}</div>`;
  const field = (id, label, attrs) => `<div class="field"><label for="${id}">${label}</label><input class="input" id="${id}" ${attrs}></div>`;
  const permNote = !isNative()
    ? '<p class="small" style="color:var(--warn)">Påminnelser skickas bara i iPhone-appen.</p>'
    : perm && perm !== 'granted'
      ? `<div class="card tight warn"><p class="small">Påminnelser är avstängda för appen.</p><button class="btn small" data-act="perm">Slå på påminnelser</button></div>` : '';

  return `
    <header class="between"><h1 class="h2">Mer</h1></header>

    <section class="card">
      <span class="title">Bärtid</span>
      <div class="grid2">${field('s-goal', 'Mål per dag, timmar', `type="number" min="12" max="24" class="input num" data-setting="wearGoal" value="${s.wearGoal}"`)}</div>
      <div>${sw('outTooLong', 'Påminn när skenan är ute för länge', `Efter ${s.outMinutes} minuter, och igen efter ${s.outMinutes * 2}`,
        field('s-out', 'Minuter', `type="number" min="5" max="180" class="input num" data-setting="outMinutes" value="${s.outMinutes}"`))}</div>
    </section>

    <section class="card">
      <span class="title">Påminnelser</span>
      ${permNote}
      <div>
        ${sw('change', 'Byte av skena', `Dagen innan kl 19 och på bytesdagen kl ${esc(s.changeTime)}`,
          field('s-change', 'Tid för byte', `type="time" data-setting="changeTime" value="${esc(s.changeTime)}"`) + '<p class="small muted" style="grid-column:1/-1;margin:0">Byt gärna på kvällen. En ny skena trycker mest de första timmarna, och då sover du.</p>')}
        ${sw('clean', 'Rengöring', `Kl ${esc(s.cleanTimes.join(' och '))}`,
          field('s-c1', 'Morgon', `type="time" data-clean="0" value="${esc(s.cleanTimes[0])}"`) + field('s-c2', 'Kväll', `type="time" data-clean="1" value="${esc(s.cleanTimes[1])}"`))}
        ${sw('chewies', 'Tuggkuddar', `De första ${s.chewieDays} dagarna med ny skena`,
          field('s-chew', 'Antal dagar', `type="number" min="0" max="7" class="input num" data-setting="chewieDays" value="${s.chewieDays}"`))}
        ${sw('appointments', 'Besök', 'Dagen innan och två timmar innan')}
        ${st.retainer ? sw('retainer', 'Retainer', `Varje kväll kl ${esc(st.retainer.time)}`,
          field('s-ret', 'Tid', `type="time" data-retainer value="${esc(st.retainer.time)}"`)) : ''}
      </div>
    </section>

    <section class="card">
      <span class="title">iPhonen</span>
      <div>
        <div class="rem"><label class="switch"><span><span class="title" style="display:block;font-size:14px">Visa i kalendern</span><span class="small muted">${isNative() ? 'Bytesdagar och besök i en egen kalender som heter Brace Yourself. Den uppdateras när schemat flyttas.' : 'Finns i iPhone-appen.'}</span></span>
          <input type="checkbox" data-calendar ${s.calendar ? 'checked' : ''} ${isNative() ? '' : 'disabled'}></label></div>
      </div>
      <div class="list">
        ${[
          ['grid', 'Widget', 'Håll fingret på hemskärmen, tryck på + och välj Brace Yourself. Från widgeten kan du ta ut och sätta i skenan. Den finns också för låsskärmen.'],
          ['timer', 'Timer på låsskärmen', 'När skenan är ute syns tiden på låsskärmen, i Dynamic Island och på Apple Watch.'],
          ['mic', 'Siri och Genvägar', 'Säg ”Ta ut skenan i Brace Yourself” eller ”Sätt i skenan i Brace Yourself”. Du kan också lägga det på Åtgärdsknappen.'],
          ['tooth', 'Snabbval', 'Håll fingret på appikonen för att ta ut eller sätta i skenan direkt.'],
        ].map(([ic, t, d]) => `<div class="item" style="cursor:default"><span class="badge">${icon(ic, 18)}</span><span style="flex:1"><span class="title" style="display:block;font-size:14px">${t}</span><span class="small muted">${d}</span></span></div>`).join('')}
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
    set((st) => ({ ...st, settings: { ...st.settings, remind: { ...st.settings.remind, [k]: el.checked } } }));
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
  if (el.dataset.calendar != null) {
    const on = el.checked;
    set((st) => ({ ...st, settings: { ...st.settings, calendar: on } }), { silent: true });
    if (on) {
      syncCalendar(ctx.state, { force: true }).then((r) => {
        if (r.ok) toast('Bytesdagar och besök finns nu i kalendern');
        else {
          set((st) => ({ ...st, settings: { ...st.settings, calendar: false } }));
          toast(r.denied ? 'Tillåt kalendern för Brace Yourself i iPhonens Inställningar' : 'Kalendern kunde inte uppdateras');
        }
      });
    } else {
      removeCalendar();
      toast('Kalendern Brace Yourself är borttagen');
    }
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
