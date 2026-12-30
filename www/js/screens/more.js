import { tr } from '../changes.js';
import { seal, unseal } from '../vault.js';
import { ctx, set, go, register, syncAll } from '../core.js';
import { esc, icon, openSheet, closeSheet, toast, confirmSheet } from '../ui.js';
import { permission, requestPermission, reschedule } from '../notify.js';
import { isNative, clearExports, shareFile, blobToBase64, plugin } from '../native.js';
import { buildReport } from '../report.js';
import * as photos from '../photos.js';
import * as store from '../store.js';
import { todayStr, fmtDuration, validDay } from '../dates.js';
import { breakFollowups } from '../routine.js';
import { resetForm } from './setup.js';
import { syncCalendar, removeCalendar, clearDeviceEvents } from '../device.js';
import { t, tn } from '../i18n.js';
import { THEMES, applyLook, preview } from '../appearance.js';

let perm = null;

// Tema, läge och språk sparas och slår igenom direkt i hela appen.
function setLook(patch) {
  set((st) => ({ ...st, settings: { ...st.settings, ...patch } }), { silent: true });
  applyLook(ctx.state.settings);
  ctx.render();
}

function caption(title, note = '') {
  return `<span class="pref-caption"><span>${title}</span>${note ? `<small>${note}</small>` : ''}</span>`;
}

function group(id, title, body) {
  return `<section class="card preferences" aria-labelledby="${id}">
    <h2 class="title" id="${id}">${title}</h2>${body}</section>`;
}

// Tider och antal ändras på raden. Etiketten styr enbart reglaget.
function toggle(id, title, checked, attr, { note = '', control = '', below = '' } = {}) {
  return `<div class="preference">
    <div class="pref-line">
      <label for="${id}">${caption(title, note)}</label>
      ${control}
      <label class="switch" for="${id}"><input type="checkbox" id="${id}" ${attr} ${checked ? 'checked' : ''}></label>
    </div>${below}
  </div>`;
}

function link(action, glyph, title, note = '') {
  return `<button class="pref-action" id="pref-${action}" data-act="${action}">
    ${icon(glyph, 18)}${caption(title, note)}${icon('chevron', 16)}</button>`;
}

function duration(key, title, current, min, max, step, format) {
  const values = Array.from({ length: (max-min)/step+1 }, (_,i) => min+i*step);
  // Äldre planer kan ha sparade tider mellan dagens valbara intervall.
  if (Number.isFinite(current) && !values.includes(current)) values.unshift(current);
  return `<select class="pref-value num" aria-label="${title}" id="s-${key}" data-setting="${key}">
    ${values.map(n => `<option value="${n}" ${current === n ? 'selected' : ''}>${format(n)}</option>`).join('')}
  </select>`;
}

function timeField(id, label, value, attr) {
  return `<input class="pref-value num" type="time" required id="${id}" aria-label="${label}" ${attr} value="${esc(value)}">`;
}

function wearSettings(s) {
  const pause = tr('Paustid per dag','Daily break time') + ' · ' + fmtDuration((24-s.wearGoal)*3600000);
  const goal = duration('wearGoal', t('Mål per dag, timmar'), s.wearGoal, 12, 24, 1, n => `${n} ${t('t')}`);
  return group('wear-settings', t('Bärtid och pauser'), `
    <div class="pref-line">
      ${caption(t('Mål per dag'), pause)}${goal}
    </div>`);
}

function reminderSettings({ settings:s, retainer }, native) {
  const r = s.remind;
  const followups = breakFollowups(s);
  const eveningBefore = s.changeReminder === 'eveningBefore';
  const reminder = (key, title, options) => toggle('r-'+key, title, r[key], `data-remind="${key}"`, options);
  const permissionNote = !native
    ? `<p class="small muted">${t('Påminnelser skickas bara i iPhone-appen.')}</p>`
    : s.deferNotifications || (perm && perm !== 'granted')
      ? `<div class="pref-permission"><p class="small">${t('Påminnelser är avstängda för appen.')}</p>
         <button class="btn small" data-act="perm">${t('Slå på påminnelser')}</button></div>` : '';
  const tips = tr('Rengöringstips','Cleaning tips');
  const rows = [];
  if (retainer) {
    rows.push(reminder('retainer', t('Retainer'), {
      control: timeField('s-ret', tr('Tid för retainer','Retainer time'), retainer.time, 'data-retainer')
    }));
  } else {
    rows.push(
      reminder('outTooLong', tr('Upprepa efter paus','Repeat after break'), {
        note: tr('Bara om skenan fortfarande är ute','Only while the aligner is still out'),
        control: r.outTooLong ? duration('outMinutes', t('Minuter mellan påminnelserna'), followups.minutes, 15, 120, 5, n => n+' min') : '',
        below: r.outTooLong ? `<div class="pref-line">
          ${caption(t('Antal uppföljningar'))}
          ${duration('pauseFollowups', t('Antal uppföljningar'), followups.count, 1, 2, 1, n => n)}
        </div>` : ''
      }),
      reminder('change', t('Byte av skena'), {
        control: (r.change || (native && s.calendar)) ? timeField('s-change', t('Tid för byte'), s.changeTime, 'data-setting="changeTime"') : '',
        below: r.change ? `<div class="pref-line">
          ${caption(t('När ska påminnelsen skickas?'), eveningBefore ? '19:00' : '')}
          <select class="pref-value change-reminder" aria-label="${t('När ska påminnelsen skickas?')}" data-setting="changeReminder">
            <option value="atTime" ${s.changeReminder === 'atTime' ? 'selected' : ''}>${t('Vid bytestiden')}</option>
            <option value="eveningBefore" ${eveningBefore ? 'selected' : ''}>${t('Kvällen före')}</option>
          </select>
        </div>` : ''
      }),
      reminder('reorder', tr('Kontakta tandläkaren om fler skenor','Contact your dentist for more aligners'), {
        note: tr('Utgår från skenorna hemma som du anger i Min resa.','Based on the aligners at home you enter in My journey.'),
        control: r.reorder ? duration('reorderAt', tr('Kommande skenor kvar hemma','Upcoming aligners left at home'), s.reorderAt, 1, 10, 1, n => n+tr(' kvar',' left')) : ''
      })
    );
  }
  rows.push(reminder('appointments', t('Tandläkarbesök'), {
    note: t('Dagen före'),
    below: `<p class="small muted visit-help">${tr('Lägg till besöket via + uppe till höger i Kalender.','In Calendar, tap + at the top right to add your appointment.')}</p>`
  }));
  if (r.appointments) rows.push(reminder('appointmentSoon', t('Även två timmar före besöket')));
  if (!retainer) {
    rows.push(
      reminder('clean',t('Borsta och rengör'), {
        control: `<button class="plain pref-help" data-act="clean-tips" aria-label="${tips}" title="${tips}">${icon('info',17)}</button>`,
        below: r.clean ? `<div class="pref-times">${[t('Morgon'),t('Kväll')].map((name,i) =>
          `<label>${name}${timeField('s-clean-'+i, name, s.cleanTimes[i], `data-clean="${i}"`)}</label>`).join('')}</div>` : ''
      }),
      reminder('chewies', t('Tuggkuddar'), {
        note: tr('Efter varje byte','After each change'),
        control: r.chewies ? duration('chewieDays', t('Antal dagar'), s.chewieDays, 1, 7, 1, n => tn(n,'dag','dagar')) : ''
      })
    );
  }
  return group('reminders', t('Påminnelser'), permissionNote + rows.join(''));
}

function reports({ settings:s, retainer }) {
  return group('reports', tr('Rapporter','Reports'), `
    ${retainer ? '' : `<div class="weekly-settings">
      ${link('week-report','log',tr('Visa veckorapport','View weekly report'))}
      ${toggle('s-weekly', tr('Påminn om veckorapporten','Weekly report reminder'), s.weeklyReport, 'data-setting="weeklyReport"', {
        note: tr('Få en notis på söndagar kl. 19.00.','Get a notification on Sundays at 19:00.')
      })}
    </div>`}
    ${link('report','file',t('Rapport till tandläkaren'),tr('PDF med bärtid, schema, anteckningar och foton','PDF with wear time, schedule, notes and photos'))}`);
}

function appearance(s, native) {
  const choices = (key, label, options) => `<div class="pref-options">
    <span id="s-${key}">${label}</span>
    <div class="seg" role="group" aria-labelledby="s-${key}">
      ${options.map(([value, name]) => `<button id="s-${key}-${value}" data-act="${key}" data-v="${value}" aria-pressed="${s[key] === value}">${name}</button>`).join('')}
    </div></div>`;
  return group('appearance',t('Utseende och språk'),`
    <div class="themes" role="group" aria-label="${t('Tema')}">
      ${THEMES.map(th => `<button id="s-theme-${th.id}" data-act="theme" data-v="${th.id}" aria-pressed="${s.theme === th.id}">
        <span class="swatch" style="background:${preview(th)[0]}"><i style="background:${preview(th)[1]}"></i></span>
        <span class="small">${th.label}</span></button>`).join('')}
    </div>
    ${choices('mode',t('Läge'),[['auto',t('Automatiskt')],['light',t('Ljust')],['dark',t('Mörkt')]])}
    ${native ? link('choose-icon','grid',tr('Appikon','App icon')) : ''}
    ${choices('lang',t('Språk'),[['auto',t('Telefonens')],['sv','Svenska'],['en','English']])}`);
}

function phoneSettings(s) {
  return group('phone-settings', 'iPhone', `
    ${toggle('s-calendar',tr('Synka med Kalender','Sync with Calendar'),s.calendar,'data-calendar',{
      note:tr('Skenbyten och tandläkarbesök','Aligner changes and appointments')
    })}
    ${s.calendarRemovalPending ? link('retry-calendar-removal', 'trash', tr('Försök ta bort kalendern igen', 'Retry calendar removal')) : ''}
    ${link('iphone-tips','grid',t('Widget, Siri och låsskärmen'))}`);
}

function dataSettings(native) {
  return group('data-settings',tr('Data och integritet','Data and privacy'),`
    ${native ? link('app-lock','shield',tr('Applås','App lock'),tr('Face ID, Touch ID eller kod','Face ID, Touch ID or passcode')) : ''}
    ${link('backup','download',t('Spara säkerhetskopia'),tr('Alla uppgifter och foton','All your data and photos'))}
    <label class="pref-action">
      ${icon('upload',18)}${caption(t('Läs in säkerhetskopia'))}${icon('chevron',16)}
      <input type="file" accept="application/json,.json" class="sr-only" data-restore>
    </label>
    <p class="small muted">${tr('Dina uppgifter sparas på enheten, utan konto eller spårning. Appen är oberoende av skentillverkare.','Data stays on this device. No account or tracking. The app is independent of aligner manufacturers.')}</p>`);
}

export function render() {
  const st = ctx.state;
  const native = isNative();
  return `<h1 class="sr-only">${t('Inställningar')}</h1>
    ${st.retainer ? '' : wearSettings(st.settings)}
    ${reminderSettings(st,native)}
    ${reports(st)}
    ${appearance(st.settings,native)}
    ${native ? phoneSettings(st.settings) : ''}
    ${dataSettings(native)}
    <footer class="pref-footer">
      <p class="small muted">${tr('Brace Yourself är ett stöd för din behandling. Följ alltid din tandläkares instruktioner.','Brace Yourself helps you follow your treatment. Always follow your dentist’s instructions.')}</p>
      <button class="plain" data-act="reset">${icon('trash',16)} ${t('Radera allt och börja om')}</button>
    </footer>`;
}

export async function mounted() {
  if (!isNative()) return;
  const p = await permission();
  if (p !== perm) {
    perm = p;
    if (ctx.tab === 'mer') ctx.render();
  }
}

// Inställningsfält sparas när de ändras.
export function onSettingChange(el) {
  const { remind, setting, clean, calendar, retainer } = el.dataset;
  if (remind) {
    set(st => ({ ...st, settings: { ...st.settings, remind: { ...st.settings.remind, [remind]:el.checked } } }));
    return;
  }
  if (el.type === 'time' && !el.value) {
    el.value = el.defaultValue;
    return;
  }
  if (setting) {
    let value = el.value;
    if (el.type === 'checkbox') value = el.checked;
    else if (el.type === 'select-one' && setting !== 'changeReminder') value = Number(value);
    set(st => ({ ...st, settings: { ...st.settings, [setting]:value } }));
    return;
  }
  if (clean != null) {
    set(st => {
      const cleanTimes = st.settings.cleanTimes.slice();
      cleanTimes[Number(clean)] = el.value;
      return { ...st, settings: { ...st.settings, cleanTimes } };
    });
    return;
  }
  if (calendar != null) {
    const on = el.checked;
    set((st) => ({ ...st, settings: { ...st.settings, calendar: on, calendarRemovalPending: !on } }));
    if (on) {
      syncCalendar(ctx.state, { force: true }).then((r) => {
        if (r.ok) toast(t('Bytesdagar och tandläkarbesök finns nu i kalendern'));
        else {
          set((st) => ({ ...st, settings: { ...st.settings, calendar: false } }));
          toast(t(r.denied ? 'Tillåt kalendern för Brace Yourself i iPhonens Inställningar' : 'Kalendern kunde inte uppdateras'));
        }
      });
    } else {
      finishCalendarRemoval().catch(console.error);
    }
    return;
  }
  if (retainer != null && el.value) {
    set((st) => ({ ...st, retainer: { ...st.retainer, time: el.value } }));
  }
}

async function finishCalendarRemoval() {
  const result = await removeCalendar();
  if (result.ok) {
    set(st => ({ ...st, settings: { ...st.settings, calendarRemovalPending: false } }));
    toast(t('Kalendern Brace Yourself är borttagen'));
  } else {
    toast(tr('Synken är avstängd. Kalendern finns kvar. Försök igen eller ta bort den i Kalender.', 'Sync is off. The calendar remains. Try again or remove it in Calendar.'));
  }
}

export function validateBackup(data) {
  const x = data?.state;
  if (data?.app !== 'braceyourself' || data.version !== 1 || !x?.setupDone ||
      !Array.isArray(data.photos) || !Array.isArray(x.phases) || !x.phases.length ||
      !Array.isArray(x.changes) || !x.changes.length || !Array.isArray(x.out) ||
      !Array.isArray(x.appointments) || !(x.settings?.wearGoal > 0 && x.settings.wearGoal <= 24) ||
      !x.phases.every(p => store.validPhase([], p, { legacy: true }))) throw Error('format');
  const count = x.phases.reduce((n,p) => n + p.count, 0);
  if (count > 10000 || !x.changes.every(c => Number.isInteger(c.idx) && c.idx >= 0 && c.idx < count && validDay(c.date)
      && (c.plannedDate == null || validDay(c.plannedDate))) ||
      (x.plannedDates != null && (typeof x.plannedDates !== 'object' || Array.isArray(x.plannedDates) ||
        !Object.entries(x.plannedDates).every(([i,date]) => /^(0|[1-9]\d*)$/.test(i) && Number(i) < count && validDay(date)))) ||
      !x.appointments.every(visit => visit && typeof visit.id === 'string' && validDay(visit.date) &&
        (!visit.time || /^([01]\d|2[0-3]):[0-5]\d$/.test(visit.time))) ||
      !x.out.every(o => Number.isFinite(o.s) && (o.e == null || Number.isFinite(o.e) && o.e >= o.s)) ||
      !data.photos.every(p => typeof p.id === 'string' && p.id && p.id !== photos.RESTORE_MARKER && Number.isInteger(p.idx) &&
        typeof p.data === 'string' && p.data.startsWith('data:image/jpeg;base64,')) ||
      new Set(data.photos.map(p => p.id)).size !== data.photos.length) throw Error('data');
  for(let i=1;i<x.out.length;i++){
    const previous=x.out[i-1];
    if(previous.e==null || x.out[i].s<previous.e)throw Error('overlapping pauses');
  }
  return store.fromSaved(x);
}

function passwordPrompt(create) {
  const title=create?t('Spara säkerhetskopia'):t('Öppna säkerhetskopia');
  return new Promise(resolve=>{
    const el=openSheet(`<h2 class="h2">${title}</h2><p class="small soft">${create?tr('Skydda kopian med ett lösenord på minst 12 tecken. Lösenordet kan inte återställas.','Protect the backup with at least 12 characters. You cannot recover a lost password.'):t('Ange lösenordet för kopian.')}</p>
      <input class="input" type="password" placeholder="${t('Lösenord')}" aria-label="${t('Lösenord')}" autocomplete="${create?'new-password':'current-password'}">
      ${create?`<input class="input" type="password" aria-label="${t('Upprepa lösenordet')}" placeholder="${t('Upprepa lösenordet')}" autocomplete="new-password">`:''}
      <button class="btn" data-accept>${create?tr('Spara krypterad kopia','Save encrypted backup'):t('Fortsätt')}</button>
      ${create?`<button class="plain backup-plain" data-plain>${tr('Spara utan lösenord','Save without a password')}</button>`:''}
      <button class="btn ghost" data-act="close-sheet">${t('Avbryt')}</button>`,{label:title,onClose:()=>resolve(null)});
    if(create)el.querySelector('[data-plain]').onclick=()=>{resolve('');closeSheet();};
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
    next.settings.calendarRemovalPending = ctx.state.settings.calendarRemovalPending;
    next.settings.deferNotifications = !!ctx.state.settings.deferNotifications;
    const ok = await confirmSheet({ title: t('Läsa in säkerhetskopian?'), text: t`Från ${data.savedAt?.slice(0, 10) || '?'}, med ${data.photos?.length || 0} foton. Allt som finns i appen nu ersätts.`, ok: t('Läs in'), danger: true });
    if (!ok) return;
    const rows = [];
    for (const { data: url, ...p } of data.photos) {
      const blob = await (await fetch(url)).blob();
      await photos.loadImage(url);
      rows.push({ ...p, blob });
    }
    ctx.restoring = true;
    try {
      const restoreId = store.queueRestore(next, !!ctx.storageError);
      try { await photos.importAll(rows, restoreId); }
      finally {
        const restored = await store.finishRestore(photos.restoreMarker).catch(error => {
          ctx.storageError = error;
          ctx.render();
          throw error;
        });
        if (restored) {
          ctx.state = restored;
          ctx.storageError = null;
        }
      }
    } finally { ctx.restoring = false; }
    applyLook(next.settings);
    toast(t('Säkerhetskopian är inläst'));
    go('idag');
    syncAll();
  } catch (e) {
    console.error(e);
    toast(t('Filen gick inte att läsa'));
  }
}

register({
  'retry-calendar-removal': finishCalendarRemoval,
  privacy: () => {
    const title=tr('Integritetspolicy','Privacy policy');
    const sections=[
      [tr('På din enhet','On your device'),tr('Brace Yourself sparar din plan, bärtid, besök, inställningar, anteckningar och foton lokalt. Appen kräver inget konto. Utvecklaren samlar inte in dessa uppgifter och appen innehåller ingen reklam eller spårning.','Brace Yourself stores your plan, wear time, appointments, preferences, notes and photos locally. No account is needed. The developer does not collect these data. The app contains no ads or tracking.')],
      [tr('Kamera och applås','Camera and app lock'),tr('Kameran används för dina framstegsbilder. Bildjämförelser bearbetas på enheten. Om du aktiverar applås kontrollerar iOS din identitet utan att lämna ut biometriska uppgifter till appen.','The camera takes progress photos. Comparisons are processed on your device. If you enable app lock, iOS verifies your identity without giving the app your biometric data.')],
      [tr('Kliniksökning','Clinic search'),tr('Apple Kartor använder det du skriver i klinikfältet för att ge förslag. Med platsåtkomst visas närmaste förslag först. Appen sparar inte din position.','Apple Maps uses what you type in the clinic field to suggest businesses. With location access, the nearest suggestions appear first. The app does not store your location.')],
      [tr('Utanför appen','Outside the app'),tr('Notiser, widgetar, låsskärmen och Apple Watch kan visa delar av din plan och paustid även med applås. Om du väljer att kopiera byten och besök till kalendern kan ditt kalenderkonto synka dem till andra enheter. Behörigheter kan ändras i iPhones inställningar.','Notifications, widgets, the Lock Screen and Apple Watch may show parts of your plan and break timing even with app lock on. If you copy changes and appointments to your calendar, your calendar account may sync them across devices. Manage permissions in iPhone Settings.')],
      [tr('Kontakt','Contact'),tr('Mejla Kenny Andersson på kontakt@bildagboken.com om integritet eller radering av supportmejl. Vi använder din adress och ditt meddelande för att besvara frågan. Skicka inga hälsouppgifter eller foton.','For privacy questions or to request deletion of support messages, email Kenny Andersson at kontakt@bildagboken.com. We use your address and message to answer your request. Please leave out health information and photos.')],
      [tr('Kopior och radering','Copies and deletion'),tr('Du väljer själv vart rapporter, filmer och säkerhetskopior skickas. Även enhetens säkerhetskopior kan innehålla appdata. Använd Radera allt och börja om i Inställningar för att rensa appens lokala data. Radera delade filer och externa kopior separat.','You choose where to send reports, videos and backups. Device backups may also contain app data. Use the reset option in Settings to erase local app data. Delete shared files and external copies separately.')],
    ];
    openSheet(`<div class="between"><h2 class="h2">${title}</h2><button class="iconbtn" data-act="close-sheet" aria-label="${t('Stäng')}">${icon('close')}</button></div>
      ${sections.map(([heading,body])=>`<h3>${heading}</h3><p class="small soft">${body}</p>`).join('')}`,{label:title});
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
    if (p === 'granted') {
      set(st=>({...st,settings:{...st.settings,deferNotifications:false}}),{silent:true});
      toast(t('Påminnelser är påslagna'));
    }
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
  backup: async () => {
    const pass=await passwordPrompt(true);
    if(pass===null)return;
    const secure=pass!=='';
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
    const calendar = await removeCalendar();
    if (!calendar.ok && !await confirmSheet({
      title: tr('Kalendern finns kvar', 'The calendar remains'),
      text: tr('Vill du ändå radera uppgifterna i appen? Du kan ta bort kalendern i iPhones Kalender.', 'Delete the data in the app anyway? You can remove the calendar in iPhone Calendar.'),
      ok: tr('Radera uppgifterna i appen', 'Delete app data'), danger: true,
    })) return;
    await clearDeviceEvents();
    await photos.clearAll();
    await clearExports();
    store.clear();
    resetForm();
    set(store.defaults());
    ctx.tab = 'idag';
    ctx.render({ scrollTop: true });
  },
});
