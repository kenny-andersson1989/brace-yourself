import { seal, unseal } from '../vault.js';
import { settings as studioSettings } from '../studio.js';
// Mer: bärtidsmål, påminnelser med sina tider, tema och språk, iPhonen, rapport, säkerhetskopia och om appen.

import { ctx, set, go, register } from '../core.js';
import { esc, icon, openSheet, closeSheet, toast, confirmSheet } from '../ui.js';
import { permission, requestPermission, reschedule } from '../notify.js';
import { isNative, shareFile, blobToBase64, plugin, haptic } from '../native.js';
import { buildReport } from '../report.js';
import * as photos from '../photos.js';
import * as store from '../store.js';
import { todayStr } from '../dates.js';
import { resetForm } from './setup.js';
import { syncCalendar, removeCalendar } from '../device.js';
import { t, tn } from '../i18n.js';
import { THEMES, applyLook, preview } from '../appearance.js';

let perm = null;

// Tema, läge och språk sparas och slår igenom direkt i hela appen.
function setLook(patch) {
  set((st) => ({ ...st, settings: { ...st.settings, ...patch } }), { silent: true });
  applyLook(ctx.state.settings);
  ctx.render();
}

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
  const seg = (act, cur, opts, label) => `<div class="seg" role="group" aria-label="${label}">${opts.map(([v, txt]) => `<button aria-pressed="${cur === v}" data-act="${act}" data-v="${v}">${txt}</button>`).join('')}</div>`;
  const permNote = !isNative()
    ? `<p class="small" style="color:var(--warn)">${t('Påminnelser skickas bara i iPhone-appen.')}</p>`
    : perm && perm !== 'granted'
      ? `<div class="card tight warn"><p class="small">${t('Påminnelser är avstängda för appen.')}</p><button class="btn small" data-act="perm">${t('Slå på påminnelser')}</button></div>` : '';
  const om = s.outMinutes;
  // Siffror ändras med minus och plus, som i iPhonens inställningar.
  const num = (k, label, unit, min, max, step = 1) => `<div class="numrow"><span>${label}</span>
    <div class="mini-stepper"><button data-act="setting-step" data-k="${k}" data-d="${-step}" data-min="${min}" data-max="${max}" aria-label="${t('Minska')}" ${s[k] <= min ? 'disabled' : ''}>−</button>
    <span class="num">${s[k]}${unit ? ' ' + unit : ''}</span>
    <button data-act="setting-step" data-k="${k}" data-d="${step}" data-min="${min}" data-max="${max}" aria-label="${t('Öka')}" ${s[k] >= max ? 'disabled' : ''}>+</button></div></div>`;

  return `
    <header class="top-bar"><h1 class="h2">${t('Mer')}</h1></header>

    <section class="card">
      <span class="title">${t('Bärtid')}</span>
      ${num('wearGoal', t('Mål per dag'), t('t'), 12, 24)}
      <div>${sw('outTooLong', t('Påminn när skenan är ute'), t`Var ${om}:e minut tills du har satt i den igen`,
        num('outMinutes', t('Minuter mellan påminnelserna'), 'min', 10, 120, 5))}</div>
    </section>

    <section class="card">
      <span class="title">${t('Påminnelser')}</span>
      ${permNote}
      <div>
        ${sw('change', t('Byte av skena'), t`Dagen innan kl 19 och på bytesdagen kl ${esc(s.changeTime)}`,
          field('s-change', t('Tid för byte'), `type="time" data-setting="changeTime" value="${esc(s.changeTime)}"`) + `<p class="small muted" style="grid-column:1/-1;margin:0">${t('Byt gärna på kvällen. En ny skena trycker mest de första timmarna, och då sover du.')}</p>`)}
        ${sw('clean', t('Borsta tänderna och rengör skenan'), t`Morgon kl ${esc(s.cleanTimes[0])} och kväll kl ${esc(s.cleanTimes[1])}`,
          field('s-c1', t('Morgon'), `type="time" data-clean="0" value="${esc(s.cleanTimes[0])}"`) + field('s-c2', t('Kväll'), `type="time" data-clean="1" value="${esc(s.cleanTimes[1])}"`))}
        ${sw('chewies', t('Tuggkuddar'), t`De första ${s.chewieDays} dagarna med ny skena`,
          num('chewieDays', t('Antal dagar'), '', 1, 7))}
        ${sw('appointments', t('Tandläkarbesök'), t('Dagen innan och två timmar innan besöket hos tandläkaren'))}
        ${sw('reorder', t('Beställ nya skenor'), t`När ${tn(s.reorderAt, 'skena', 'skenor')} är kvar`, num('reorderAt', t('Skenor kvar'), '', 1, 10))}
        ${st.retainer ? sw('retainer', t('Retainer'), t`Varje kväll kl ${esc(st.retainer.time)}`,
          field('s-ret', t('Tid'), `type="time" data-retainer value="${esc(st.retainer.time)}"`)) : ''}
      </div>
    </section>

    <section class="card">
      <span class="title">${t('Utseende och språk')}</span>
      <div class="field"><span class="label">${t('Tema')}</span>
        <div class="themes" role="group" aria-label="${t('Tema')}">${THEMES.map((th) => `<button data-act="theme" data-v="${th.id}" aria-pressed="${s.theme === th.id}" aria-label="${t(th.label)}">
          <span class="swatch" style="background:${preview(th)[0]}"><i style="background:${preview(th)[1]}"></i></span><span class="small">${t(th.label)}</span></button>`).join('')}</div></div>
      <div class="field"><span class="label">${t('Läge')}</span>${seg('mode', s.mode, [['auto', t('Automatiskt')], ['dark', t('Mörkt')], ['light', t('Ljust')]], t('Läge'))}
        ${s.mode === 'auto' ? `<span class="small muted">${t('Följer telefonens inställning.')}</span>` : ''}</div>
      <div class="field"><span class="label">${t('Språk')}</span>${seg('lang', s.lang, [['auto', t('Telefonens')], ['sv', 'Svenska'], ['en', 'English']], t('Språk'))}</div>
    </section>

    <section class="card">
      <span class="title">${t('iPhonen')}</span>
      <div>
        <div class="rem"><label class="switch"><span><span class="title" style="display:block;font-size:14px">${t('Visa i kalendern')}</span><span class="small muted">${isNative() ? t('Bytesdagar och tandläkarbesök i en egen kalender som heter Brace Yourself. Den uppdateras när schemat flyttas.') : t('Finns i iPhone-appen.')}</span></span>
          <input type="checkbox" data-calendar ${s.calendar ? 'checked' : ''} ${isNative() ? '' : 'disabled'}></label></div>
      </div>
      <div class="list">
        <button class="item" data-act="iphone-tips"><span class="badge">${icon('grid', 18)}</span><span style="flex:1;min-width:0"><span class="title" style="display:block;font-size:14px">${t('Widget, Siri och låsskärmen')}</span><span class="small muted">${t('Ta ut och sätt i skenan utan att öppna appen')}</span></span>${icon('chevron', 18)}</button>
      </div>
    </section>

    ${studioSettings(st)}
    <section class="card">
      <span class="title">${t('Dela och spara')}</span>
      <div class="list">
        <button class="item" data-act="report"><span class="badge">${icon('file', 18)}</span><span style="flex:1"><span class="title" style="display:block;font-size:14px">${t('Rapport till tandläkaren')}</span><span class="small muted">${t('PDF med schema, bärtid, anteckningar och foton')}</span></span>${icon('chevron', 18)}</button>
        <button class="item" data-act="backup" data-secure="yes"><span class="badge">${icon('shield',18)}</span><span style="flex:1"><b>${t('Krypterad kopia')}</b><span class="small muted" style="display:block">iCloud Drive · ${t('Lösenord')}</span></span>${icon('chevron',18)}</button>
        <button class="item" data-act="backup"><span class="badge">${icon('download', 18)}</span><span style="flex:1"><span class="title" style="display:block;font-size:14px">${t('Spara säkerhetskopia')}</span><span class="small muted">${t('En fil med allt, även foton. Spara den i Filer eller iCloud.')}</span></span>${icon('chevron', 18)}</button>
        <label class="item" style="cursor:pointer"><span class="badge">${icon('upload', 18)}</span><span style="flex:1"><span class="title" style="display:block;font-size:14px">${t('Läs in säkerhetskopia')}</span><span class="small muted">${t('Ersätter allt som finns i appen nu')}</span></span>${icon('chevron', 18)}
          <input type="file" accept="application/json,.json" class="sr-only" data-restore></label>
      </div>
    </section>

    <section class="card">
      <span class="title">${t('Om Brace Yourself')}</span>
      <p class="small soft">${t('Brace Yourself hjälper dig att följa schemat för genomskinliga tandskenor. Appen ersätter inte råd från din tandläkare eller tandreglerare: följ alltid deras instruktioner.')}</p>
      <p class="small muted">${t('Allt sparas bara på din telefon. Ingen inloggning, ingen spårning. Appen har ingen koppling till någon tillverkare av tandskenor.')}</p>
      <button class="btn danger block" data-act="reset">${t('Radera allt och börja om')}</button>
    </section>`;
}

const expanded = new Set();
export async function mounted() {
  document.querySelectorAll('#view > section.card').forEach((section,i)=>{
    const title=section.querySelector(':scope > .title');
    if(!title)return;
    const group=document.createElement('details');
    group.className='settings-group';
    group.open=expanded.has(i);
    const summary=document.createElement('summary');
    summary.textContent=title.textContent;
    title.remove();
    section.replaceWith(group);
    group.append(summary,section);
    group.ontoggle=()=>group.open?expanded.add(i):expanded.delete(i);
  });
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
    const v = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Number(el.value) : el.value;
    if (el.type === 'number' && !(v >= Number(el.min) && v <= Number(el.max))) { toast(t`Välj ett värde mellan ${el.min} och ${el.max}`); return; }
    if (!v && v !== 0 && v !== false) return;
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
        if (r.ok) toast(t('Bytesdagar och tandläkarbesök finns nu i kalendern'));
        else {
          set((st) => ({ ...st, settings: { ...st.settings, calendar: false } }));
          toast(t(r.denied ? 'Tillåt kalendern för Brace Yourself i iPhonens Inställningar' : 'Kalendern kunde inte uppdateras'));
        }
      });
    } else {
      removeCalendar();
      toast(t('Kalendern Brace Yourself är borttagen'));
    }
    return;
  }
  if (el.dataset.retainer != null && el.value) {
    set((st) => ({ ...st, retainer: { ...st.retainer, time: el.value } }));
  }
}

export function validateBackup(data) {
  const x = data?.state;
  const validDay = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
    && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v;
  if (data?.app !== 'braceyourself' || data.version !== 1 || !x?.setupDone ||
      !Array.isArray(data.photos) || !Array.isArray(x.phases) || !x.phases.length ||
      !Array.isArray(x.changes) || !x.changes.length || !Array.isArray(x.out) ||
      !Array.isArray(x.appointments) || !(x.settings?.wearGoal > 0 && x.settings.wearGoal <= 24) ||
      !x.phases.every(p => Number.isInteger(p.count) && p.count > 0 && p.count <= 1000 &&
        Number.isInteger(p.interval) && p.interval > 0 && p.interval <= 365)) throw Error('format');
  const count = x.phases.reduce((n,p) => n + p.count, 0);
  if (count > 10000 || !x.changes.every(c => Number.isInteger(c.idx) && c.idx >= 0 && c.idx < count && validDay(c.date)) ||
      !x.out.every(o => Number.isFinite(o.s) && (o.e == null || Number.isFinite(o.e) && o.e >= o.s)) ||
      !data.photos.every(p => typeof p.id === 'string' && p.id && Number.isInteger(p.idx) &&
        typeof p.data === 'string' && p.data.startsWith('data:image/jpeg;base64,')) ||
      new Set(data.photos.map(p => p.id)).size !== data.photos.length) throw Error('data');
  return store.fromSaved(x);
}

function passwordPrompt(create) {
  const title=create?t('Krypterad kopia'):t('Öppna säkerhetskopia');
  return new Promise(resolve=>{
    const el=openSheet(`<h2 class="h2">${title}</h2><p class="small soft">${create?t('Minst 12 tecken. Spara lösenordet säkert. Det kan inte återställas. Välj Spara i Filer och iCloud Drive i delningsmenyn.'):t('Ange lösenordet för kopian.')}</p>
      <input class="input" type="password" aria-label="${t('Lösenord')}" autocomplete="${create?'new-password':'current-password'}">
      ${create?`<input class="input" type="password" placeholder="${t('Upprepa lösenordet')}" autocomplete="new-password">`:''}
      <button class="btn" data-accept>${t('Fortsätt')}</button><button class="btn ghost" data-act="close-sheet">${t('Avbryt')}</button>`,{label:title,onClose:()=>resolve(null)});
    el.querySelector('[data-accept]').onclick=()=>{
      const [a,b]=el.querySelectorAll('input');
      if(!a.value || (create&&(a.value.length<12||a.value!==b.value))){toast(t('Kontrollera lösenordet'));return;}
      resolve(a.value);closeSheet();
    };
  });
}

export async function onRestore(el) {
  const f = el.files?.[0];
  el.value = '';
  if (!f) return;
  try {
    let data = JSON.parse(await f.text());
    if(data?.format==='brace-vault-1'){
      const pass=await passwordPrompt(false);
      if(!pass)return;
      try{data=await unseal(data,pass);}catch{toast(t('Fel lösenord eller skadad fil'));return;}
    }
    const next = validateBackup(data);
    // Kalenderbehörighet och kalenderkoppling är lokala för denna enhet.
    next.settings.calendar = ctx.state.settings.calendar;
    const ok = await confirmSheet({ title: t('Läsa in säkerhetskopian?'), text: t`Från ${data.savedAt?.slice(0, 10) || '?'}, med ${data.photos?.length || 0} foton. Allt som finns i appen nu ersätts.`, ok: t('Läs in'), danger: true });
    if (!ok) return;
    const rows = [];
    for (const { data: url, ...p } of data.photos) {
      const blob = await (await fetch(url)).blob();
      await photos.loadImage(url);
      rows.push({ ...p, blob });
    }
    const previous = ctx.state;
    store.save(next);
    try { await photos.importAll(rows); }
    catch (error) { store.save(previous); throw error; }
    applyLook(next.settings);
    set(next);
    toast(t('Säkerhetskopian är inläst'));
    go('idag');
  } catch (e) {
    console.error(e);
    toast(t('Filen gick inte att läsa'));
  }
}

register({
  'setting-step': ({ k, d, min, max }) => {
    haptic();
    set((st) => ({ ...st, settings: { ...st.settings, [k]: Math.min(Number(max), Math.max(Number(min), st.settings[k] + Number(d))) } }));
  },
  'iphone-tips': () => openSheet(`
    <h2 class="h2">${t('Widget, Siri och låsskärmen')}</h2>
    <div class="list">
        ${[
          ['grid', 'Widget', 'Håll fingret på hemskärmen, tryck på + och välj Brace Yourself. Från widgeten kan du ta ut och sätta i skenan. Den finns också för låsskärmen.'],
          ['timer', 'Timer på låsskärmen', 'När skenan är ute syns tiden på låsskärmen, i Dynamic Island och på Apple Watch.'],
          ['mic', 'Siri och Genvägar', 'Säg ”Ta ut skenan i Brace Yourself” eller ”Sätt i skenan i Brace Yourself”. Du kan också lägga det på Åtgärdsknappen.'],
          ['tooth', 'Snabbval', 'Håll fingret på appikonen för att ta ut eller sätta i skenan direkt.'],
        ].map(([ic, title, d]) => `<div class="item" style="cursor:default"><span class="badge">${icon(ic, 18)}</span><span style="flex:1"><span class="title" style="display:block;font-size:14px">${t(title)}</span><span class="small muted">${t(d)}</span></span></div>`).join('')}
    </div>
    <button class="btn ghost block" data-act="close-sheet">${t('Stäng')}</button>`, { label: t('Widget, Siri och låsskärmen') }),
  perm: async () => {
    const p = await requestPermission();
    perm = p;
    if (p === 'granted') { reschedule(ctx.state); toast(t('Påminnelser är påslagna')); }
    else {
      toast(t('Slå på notiser för Brace Yourself i iPhonens Inställningar'));
      try { await plugin('App')?.openUrl?.({ url: 'app-settings:' }); } catch { /* finns inte alltid */ }
    }
    ctx.render();
  },
  report: async () => {
    if (!window.jspdf) { toast(t('Rapporten laddas, försök igen om en stund')); return; }
    toast(t('Skapar rapporten…'));
    try {
      const blob = await buildReport(ctx.state);
      await shareFile(`Brace-Yourself-rapport-${todayStr()}.pdf`, blob, t('Rapport från Brace Yourself'));
    } catch (e) {
      console.error(e);
      if (!/cancel/i.test(String(e?.message))) toast(t('Rapporten kunde inte skapas'));
    }
  },
  backup: async ({secure}) => {
    const pass=secure ? await passwordPrompt(true) : null;
    if(secure&&!pass)return;
    try {
      if (!secure && !await confirmSheet({title:t('Spara säkerhetskopia'), text:t('Filen innehåller dina foton och anteckningar i klartext. Spara den på en privat plats.'), ok:t('Fortsätt')})) return;
      toast(t('Packar säkerhetskopian…'));
      const rows = await photos.exportAll();
      const list = [];
      for (const {blob, ...row} of rows) {
        list.push({...row, data: 'data:image/jpeg;base64,' + await blobToBase64(blob)});
      }
      const json = JSON.stringify({ app: 'braceyourself', version: 1, savedAt: new Date().toISOString(), state: ctx.state, photos: list });
      await shareFile(`Brace-Yourself-${secure?'vault':'sakerhetskopia'}-${todayStr()}.json`, new Blob([secure?await seal(json,pass):json], { type: 'application/json' }), t('Säkerhetskopia från Brace Yourself'));
    } catch (e) {
      console.error(e);
      if (!/cancel/i.test(String(e?.message))) toast(t('Säkerhetskopian kunde inte sparas'));
    }
  },
  theme: ({ v }) => setLook({ theme: v }),
  mode: ({ v }) => setLook({ mode: v }),
  lang: ({ v }) => setLook({ lang: v }),
  reset: async () => {
    const ok = await confirmSheet({ title: t('Radera allt?'), text: t('Schema, bärtid, anteckningar och alla foton tas bort från telefonen. Det går inte att ångra.'), ok: t('Radera allt'), danger: true });
    if (!ok) return;
    if (ctx.state.settings.calendar) await removeCalendar();
    await photos.clearAll();
    store.clear();
    resetForm();
    set(store.defaults());
    ctx.tab = 'idag';
    ctx.render({ scrollTop: true });
  },
});
