// Idag: nästa byte, bärtid med knapp för att ta ut och sätta i skenan, veckans kurva och dagens att göra.

import { ctx, set, go, register } from '../core.js';
import { esc, icon, ring, openSheet, closeSheet, toast, confirmSheet } from '../ui.js';
import { todayStr, fmtDay, fmtLong, relDays, fmtDuration, fmtTime, addDays, weekday, at } from '../dates.js';
import * as wear from '../wear.js';
import { changeTo, keepLonger, keepUntil, resume } from '../schedule.js';
import { dayStatus, streak } from '../calendar.js';
import { plan } from '../notify.js';
import { isNative, haptic } from '../native.js';
import * as photos from '../photos.js';
import { openCapture } from '../capture.js';
import { t, tn, getLang } from '../i18n.js';

const H = 3600000;

// Märker när dagens bärtidsmål nås medan appen är öppen.
let todayMet = null;
function celebrate(st) {
  const met = dayStatus(st, todayStr()).status === 'met';
  if (todayMet === false && met) { haptic('HEAVY'); setTimeout(() => toast(t('Dagens mål är nått!')), 300); }
  todayMet = met;
}

export function render() {
  const st = ctx.state;
  celebrate(st);
  if (st.retainer) return retainer();
  const s = ctx.sched;
  if (!s) return '';
  const today = todayStr();
  return `
    <header class="top-bar"><h1 class="h2">${t('Idag')}</h1>
      <div class="row" style="gap:8px"><button class="pill" data-act="go" data-tab="schema">${t`Skena ${s.curIdx + 1} / ${s.total}`}</button>
      <button class="iconbtn" data-act="upcoming" aria-label="${t('Kommande påminnelser')}">${icon('bell', 20)}</button></div>
    </header>
    ${lead(s)}
    ${s.paused ? pausedCard(s) : ''}
    ${s.changeDue ? dueCard(s) : ''}
    ${s.finished ? finishedCard() : ''}
    ${wearCard(st)}
    ${weekCard(st)}
    <div class="grid2" id="tiles">${tiles(st, s, today)}</div>`;
}

function lead(s) {
  if (s.finished) return `<p class="lead">${t('Du har gått igenom <b>alla skenor</b>. Snyggt jobbat!')}</p>`;
  if (s.paused) return `<p class="lead">${t`Behandlingen är <b>pausad</b> sedan ${esc(fmtDay(s.paused.since))}.`}</p>`;
  const nextN = s.next ? s.next.idx + 1 : null;
  if (s.changeDue) {
    const late = s.overdueDays ? `, <b class="nowrap">${tn(s.overdueDays, 'dag sent', 'dagar sent')}</b>` : '';
    return `<p class="lead">${t`Dags att byta till <b>skena ${nextN}</b>${late}.`}</p>`;
  }
  if (!s.next) {
    return `<p class="lead">${t`Din <b>sista skena</b>, klar <b class="nowrap">${relDays(s.daysToChange)}</b>.`}</p>`;
  }
  return `<p class="lead">${t`Byt till <b>skena ${nextN}</b> <b class="nowrap">${relDays(s.daysToChange)}</b>, ${esc(fmtDay(s.next.start))}.`}</p>`;
}

function pausedCard(s) {
  return `<section class="card">
    <p class="soft">${t('Schemat står still. När du fortsätter flyttas nästa byte och alla efter lika många dagar som pausen varade.')}</p>
    <span class="small muted">${t`${tn(s.paused.days, 'dag', 'dagar')} hittills.`}</span>
    <button class="btn block" data-act="resume">${icon('play', 18)} ${t('Fortsätt behandlingen')}</button></section>`;
}

function dueCard(s) {
  return `<section class="card warn">
    <div class="row"><span class="badge warn">${icon('swap')}</span>
      <div><div class="title">${t`Skena ${s.next.idx + 1} väntar`}</div>
      <div class="small muted">${t('Ta gärna foton innan du byter, så syns framstegen.')}</div></div></div>
    <button class="btn block" data-act="photo-change">${icon('camera', 18)} ${t('Ta foton och byt')}</button>
    <div class="grid2">
      <button class="btn ghost small" data-act="change-now">${t('Jag har bytt')}</button>
      <button class="btn ghost small" data-act="keep">${t('Behåll längre')}</button>
    </div></section>`;
}

function finishedCard() {
  return `<section class="card">
    <p class="soft">${t('Efter skenorna brukar man använda en retainer, oftast på natten. Appen kan påminna dig om den.')}</p>
    <button class="btn block" data-act="start-retainer">${icon('moon', 18)} ${t('Starta retainerfasen')}</button></section>`;
}

function wearCard(st) {
  const today = todayStr();
  const d = wear.day(st, today) || { worn: 0, out: 0, span: 0 };
  const o = wear.currentOut(st);
  const budget = (24 - st.settings.wearGoal) * H;
  const outPct = Math.min(1, d.out / budget);
  const over = d.out > budget;
  const budgetLine = `<div class="col" style="gap:8px">
      <div class="between small"><span class="muted">${t('Tid ute idag')}</span><span class="num ${over ? '' : 'soft'}" style="${over ? 'color:var(--warn)' : ''}">${t`${fmtDuration(d.out)} av ${fmtDuration(budget)}`}</span></div>
      <div class="bar"><div style="width:${(outPct * 100).toFixed(1)}%;${over ? 'background:var(--warn)' : ''}"></div></div></div>`;

  if (o) {
    const mins = Date.now() - o.s;
    return `<section class="card" aria-live="polite">
      <div class="row" style="gap:16px">
        ${ring(Math.min(1, mins / (st.settings.outMinutes * 60000)), { label: fmtDuration(mins, { short: true }), sub: t('ute') })}
        <div class="col" style="flex:1;min-width:0;gap:10px">
          <div><div class="label">${t('Skenan är ute')}</div><div class="big num">${t`sedan ${fmtTime(o.s)}`}</div>
          <div class="small muted">${t('Borsta tänderna och skölj skenan innan den åker in igen.')}</div></div>
        </div>
      </div>
      <button class="btn block" data-act="put-in">${icon('check', 18, 2)} ${t('Sätt i skenan')}</button>
      ${st.eatingUntil && st.eatingUntil > Date.now() && st.eatingUntil > o.s
        ? `<p class="small muted" style="text-align:center;margin:0">${t`Smaklig måltid! Nästa påminnelse kl ${fmtTime(st.eatingUntil)}.`}</p>`
        : `<button class="btn ghost small" data-act="eating">${icon('chew', 16)} ${t`Jag äter, påminn om ${st.settings.eatMinutes} min`}</button>`}
      ${budgetLine}</section>`;
  }
  const pct = d.span ? d.worn / d.span : 0;
  return `<section class="card">
    <div class="row" style="gap:16px">
      ${ring(pct, { label: `${Math.round(pct * 100)}%`, sub: t('av dagen') })}
      <div class="col" style="flex:1;min-width:0;gap:10px">
        <div><div class="label">${t('Bärtid idag')}</div><div class="big num">${fmtDuration(d.worn, { short: true })}</div>
        <div class="small muted">${t`I sedan ${fmtTime(wear.inSince(st) || Date.now())}`}</div></div>
        <button class="btn small" data-act="take-out">${icon('timer', 18, 2)} ${t('Ta ut skenan')}</button>
      </div>
    </div>
    ${budgetLine}</section>`;
}

// De senaste sju dagarna som prickar i kalenderns färger. Hela kalendern finns under Schema.
function weekCard(st) {
  const today = todayStr();
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const stats = days.map((d) => ({ d, ...dayStatus(st, d) }));
  if (stats.filter((x) => x.status === 'met' || x.status === 'missed').length < 1) {
    return `<section class="card tight"><div class="row" style="gap:12px"><span class="badge">${icon('timer', 18)}</span>
      <p class="small muted" style="margin:0">${t('Här syns veckans bärtid när första hela dagen är klar. Tryck på Ta ut skenan varje gång du tar ut den, så blir den rätt.')}</p></div></section>`;
  }
  const avg = wear.average(st, 7);
  const n = streak(st);
  return `<button class="card" data-act="go" data-tab="schema" style="gap:12px;text-align:left">
    <div class="between"><span class="title">${t('Senaste veckan')}</span>
      ${avg != null ? `<span class="chip">${t`Snitt ${fmtDuration(avg, { short: true })}`}</span>` : ''}</div>
    <div class="week-dots">${stats.map((x) => `<span class="col" style="align-items:center;gap:6px">
      <span class="cal-day ${x.status} ${x.level || ''} ${x.d === today ? 'is-today' : ''}" style="--p:${Math.round((x.pct || 0) * 100)}">${x.d.slice(8).replace(/^0/, '')}</span>
      <span class="small muted">${esc(weekday(x.d).slice(0, getLang() === 'en' ? 1 : 2).replace(/^./, (c) => c.toUpperCase()))}</span></span>`).join('')}</div>
    <div class="between small muted"><span>${n ? t`${tn(n, 'dag', 'dagar')} i rad med målet nått` : t`Mål ${st.settings.wearGoal} t om dagen`}</span><span class="row" style="gap:4px;color:var(--accent)">${t('Kalender')} ${icon('chevron', 14)}</span></div>
  </button>`;
}

function tiles(st, s, today) {
  const out = [];
  // Tuggkuddar de första dagarna.
  if (s.dayOf <= st.settings.chewieDays) {
    const n = st.chewies[today] || 0;
    const goal = st.settings.chewieTimes.length;
    out.push(tile('chew', 'chewie', t('Tuggkuddar'), n >= goal ? t('Klart för idag') : t`${n} av ${goal} idag. Tryck efter varje.`));
  }
  // Tänder och skena.
  out.push(tile('drop', 'clean-tips', t('Borsta och rengör'), nextClean(st)));
  // Foton.
  out.push(tile('camera', 'photo-current', t('Foton'), `<span data-photo-status>${t`Skena ${s.curIdx + 1}`}</span>`));
  // Tandläkarbesök.
  const appt = st.appointments.filter((a) => a.date >= today).sort((a, b) => (a.date < b.date ? -1 : 1))[0];
  if (appt) out.push(tile('calendar', 'go', esc(appt.title || t('Tandläkarbesök')), `${esc(fmtDay(appt.date))}${appt.time ? ' ' + esc(appt.time) : ''}`, 'schema'));
  // Hur känns det?
  if (out.length < 4) {
    const note = st.notes[s.curIdx];
    out.push(tile('heart', 'go', t('Hur känns skenan?'), note?.sore ? t`Ömhet ${note.sore} av 5` : t('Skriv en anteckning'), 'logg'));
  }
  return out.slice(0, 4).join('');
}

const tile = (ic, act, title, sub, tab) =>
  `<button class="tile" data-act="${act}"${tab ? ` data-tab="${tab}"` : ''}><span class="badge">${icon(ic, 18)}</span><span style="min-width:0"><span class="t" style="display:block">${title}</span><span class="s" style="display:block">${sub}</span></span></button>`;

function nextClean(st) {
  if (!st.settings.remind.clean) return t('Påminnelser avstängda');
  const now = new Date();
  const times = [...st.settings.cleanTimes].sort();
  const next = times.find((x) => at(todayStr(), x) > now);
  return next ? t`Kl ${next}` : t`Imorgon kl ${times[0]}`;
}

function retainer() {
  const st = ctx.state;
  const today = todayStr();
  const nights = st.retainerNights || {};
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  return `
    <header class="top-bar"><h1 class="h2">${t('Idag')}</h1>
      <div class="row" style="gap:8px"><span class="pill">${t('Retainerfas')}</span>
      <button class="iconbtn" data-act="upcoming" aria-label="${t('Kommande påminnelser')}">${icon('bell', 20)}</button></div></header>
    <p class="lead">${t`Retainern i <b>natt</b>, kl <b>${esc(st.retainer.time)}</b>.`}</p>
    <section class="card">
      <div class="title">${t('Senaste två veckorna')}</div>
      <div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:8px">
        ${days.map((d) => `<div class="col" style="align-items:center;gap:4px"><span style="width:30px;height:30px;border-radius:10px;display:flex;align-items:center;justify-content:center;${nights[d] ? 'background:var(--green);color:var(--green-ink)' : 'background:var(--teal);color:var(--muted)'}">${nights[d] ? icon('check', 16, 2.4) : ''}</span><span class="small muted">${weekday(d)}</span></div>`).join('')}
      </div>
      <button class="btn block" data-act="retainer-night">${nights[today] ? t('Ångra för i natt') : t('Jag har retainern i natt')}</button>
    </section>
    <section class="card tight"><p class="small muted">${t`Retainerfas sedan ${esc(fmtLong(st.retainer.since))}. Ändra tiden under Mer.`}</p></section>`;
}

export async function mounted() {
  const s = ctx.sched;
  const el = document.querySelector('[data-photo-status]');
  if (!s || !el) return;
  const n = (await photos.all()).filter((p) => p.idx === s.curIdx).length;
  el.textContent = n ? t`${tn(n, 'foto', 'foton')} av skena ${s.curIdx + 1}` : t`Inga foton av skena ${s.curIdx + 1} än`;
}

// Panelen för tänder och skena: tips, och tiderna för påminnelserna morgon och kväll.
function cleanSheet() {
  const st = ctx.state;
  const s = st.settings;
  const on = s.remind.clean;
  openSheet(`
    <h2 class="h2">${t('Borsta och rengör')}</h2>
    <div class="card tight" style="background:var(--card-2)">
      <label class="switch" style="padding:0;border:0"><span><span class="title" style="display:block;font-size:14px">${t('Påminn mig morgon och kväll')}</span>
        <span class="small muted">${t('Att borsta tänderna och rengöra skenan.')}</span></span>
        <input type="checkbox" data-remind="clean" ${on ? 'checked' : ''}></label>
      ${on ? `<div class="grid2">
        <div class="field"><label for="cs-c1">${t('Morgon')}</label><input class="input" type="time" id="cs-c1" data-clean="0" value="${esc(s.cleanTimes[0])}"></div>
        <div class="field"><label for="cs-c2">${t('Kväll')}</label><input class="input" type="time" id="cs-c2" data-clean="1" value="${esc(s.cleanTimes[1])}"></div>
      </div>` : ''}
    </div>
    <div class="list soft" style="font-size:14px">
      <div><span class="badge">${icon('tooth', 18)}</span><span>${t('Borsta tänderna morgon och kväll, och efter mat innan skenan åker in igen. Annars stängs mat in mot tänderna.')}</span></div>
      <div><span class="badge">${icon('drop', 18)}</span><span>${t('Borsta skenan mjukt med kallt eller ljummet vatten.')}</span></div>
      <div><span class="badge">${icon('alert', 18)}</span><span>${t('Inte varmt vatten. Skenan kan slå sig.')}</span></div>
      <div><span class="badge">${icon('shield', 18)}</span><span>${t('Lägg skenan i etuiet när den är ute. Servetter är den vanligaste orsaken till att skenor slängs.')}</span></div>
      <div><span class="badge">${icon('chew', 18)}</span><span>${t('Drick bara vatten med skenan i. Färgade och söta drycker kan missfärga den och skada tänderna.')}</span></div>
    </div>
    <p class="small muted">${t('Följ alltid det din tandläkare säger.')}</p>
    <button class="btn ghost block" data-act="close-sheet">${t('Stäng')}</button>`, { label: t('Borsta och rengör') });
}

register({
  go: ({ tab }) => go(tab),
  'take-out': () => {
    haptic();
    set(wear.takeOut(ctx.state));
    toast(t('Skenan är ute. Tiden räknas.'));
  },
  eating: () => {
    set((st) => ({ ...st, eatingUntil: Date.now() + st.settings.eatMinutes * 60000 }));
    toast(t('Påminnelserna väntar tills du har ätit.'));
  },
  resume: () => {
    haptic('MEDIUM');
    set((st) => resume(st));
    toast(t('Behandlingen fortsätter. Schemat är flyttat.'));
  },
  'put-in': () => {
    haptic('MEDIUM');
    const o = wear.currentOut(ctx.state);
    set(wear.putIn(ctx.state));
    if (o && Date.now() - o.s >= 60000) toast(t`Bra! Ute i ${fmtDuration(Date.now() - o.s)}.`);
  },
  'change-now': async () => {
    const s = ctx.sched;
    if (!s.next) return;
    const ok = await confirmSheet({ title: t`Byt till skena ${s.next.idx + 1} idag?`, text: t('Resten av schemat räknas från idag.'), ok: t('Ja, jag har bytt') });
    if (!ok) return;
    doChange(s.next.idx);
  },
  'photo-change': () => {
    const s = ctx.sched;
    if (!s.next) return;
    openCapture({
      idx: s.next.idx,
      title: t`Foton inför skena ${s.next.idx + 1}`,
      onDone: async (count) => {
        if (await confirmSheet({ title: t`Byt till skena ${s.next.idx + 1} nu?`, text: count ? t`${tn(count, 'foto', 'foton')} sparade.` : '', ok: t('Ja, byt nu'), cancel: t('Inte än') })) doChange(s.next.idx);
      },
    });
  },
  'photo-current': () => go('foton'),
  keep: () => keepSheet(),
  'keep-days': ({ d }) => {
    const s = ctx.sched;
    set(keepLonger(ctx.state, s.curIdx, Number(d)));
    closeSheet();
    toast(t`Nästa byte flyttat till ${fmtDay(ctx.sched.next?.start || ctx.sched.current.plannedEnd)}`);
  },
  'keep-date': () => {
    const v = document.getElementById('keep-date')?.value;
    if (!v) return;
    set(keepUntil(ctx.state, ctx.sched, v));
    closeSheet();
    toast(t`Nästa byte flyttat till ${fmtDay(v)}`);
  },
  chewie: () => {
    const today = todayStr();
    haptic();
    set((st) => ({ ...st, chewies: { ...st.chewies, [today]: (st.chewies[today] || 0) + 1 } }));
  },
  'clean-tips': () => cleanSheet(),
  upcoming: () => {
    // Det som upprepas (rengöring, tid ute) visas bara två gånger var, så att resten syns.
    const seen = {};
    const list = plan(ctx.state).filter((n) => !['clean', 'out', 'chewies', 'retainer'].includes(n.kind) || (seen[n.kind] = (seen[n.kind] || 0) + 1) <= 2).slice(0, 12);
    openSheet(`
      <h2 class="h2">${t('Kommande påminnelser')}</h2>
      ${!isNative() ? `<p class="small" style="color:var(--warn)">${t('Påminnelser skickas bara i iPhone-appen.')}</p>` : ''}
      ${list.length ? `<div class="list">${list.map((n) => `<div><span class="num small muted" style="width:92px;flex-shrink:0">${esc(fmtDay(todayStr(n.at)))}<br>${fmtTime(n.at.getTime())}</span><span><span class="title" style="display:block;font-size:14px">${esc(n.title)}</span><span class="small muted">${esc(n.body)}</span></span></div>`).join('')}</div>` : `<p class="muted">${t('Inga påminnelser är inlagda.')}</p>`}
      <button class="btn ghost block" data-act="go-settings">${t('Ändra påminnelser')}</button>`, { label: t('Kommande påminnelser') });
  },
  'go-settings': () => { closeSheet(); go('mer'); },
  'start-retainer': async () => {
    const ok = await confirmSheet({ title: t('Starta retainerfasen?'), text: t('Appen påminner dig varje kväll om att sätta i retainern. Schemat för skenorna finns kvar.'), ok: t('Starta') });
    if (!ok) return;
    set((st) => ({ ...st, retainer: { since: todayStr(), time: '21:30' }, retainerNights: st.retainerNights || {} }));
  },
  'retainer-night': () => {
    const today = todayStr();
    haptic();
    set((st) => {
      const n = { ...(st.retainerNights || {}) };
      if (n[today]) delete n[today]; else n[today] = true;
      return { ...st, retainerNights: n };
    });
  },
});

// Ändras en inställning i rengöringspanelen ritas panelen om, så att tiderna visas eller döljs.
export function refreshCleanSheet() {
  if (document.querySelector('#sheet-root [data-remind="clean"]')) cleanSheet();
}

function doChange(idx) {
  haptic('MEDIUM');
  set(changeTo(ctx.state, idx, todayStr()));
  toast(t`Skena ${idx + 1} är i. Lycka till!`);
}

function keepSheet() {
  const s = ctx.sched;
  const base = s.next ? s.next.start : s.current.plannedEnd;
  openSheet(`
    <h2 class="h2">${t`Behåll skena ${s.curIdx + 1} längre`}</h2>
    <p class="soft">${t`Alla kommande byten flyttas lika många dagar. Nästa byte är nu ${esc(fmtDay(base))}.`}</p>
    <div class="grid2">
      ${[1, 2, 3, 7].map((d) => `<button class="btn ghost" data-act="keep-days" data-d="${d}">+${tn(d, 'dag', 'dagar')}</button>`).join('')}
    </div>
    <div class="field"><label for="keep-date">${t('Eller välj datum för nästa byte')}</label>
      <input class="input" type="date" id="keep-date" min="${addDays(s.current.start, 1)}" value="${addDays(base, 1)}"></div>
    <button class="btn block" data-act="keep-date">${t('Flytta till datumet')}</button>
    ${(ctx.state.extra[s.curIdx] || 0) > 0 ? `<button class="btn ghost block" data-act="keep-days" data-d="${-(ctx.state.extra[s.curIdx])}">${t('Återställ till ursprungligt datum')}</button>` : ''}`, { label: t('Behåll längre') });
}
