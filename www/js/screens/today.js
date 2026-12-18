// Idag: nästa byte, bärtid med knapp för att ta ut och sätta i skenan, veckans kurva och dagens att göra.

import { ctx, set, go, register } from '../core.js';
import { esc, icon, ring, curve, curveDot, openSheet, closeSheet, toast, confirmSheet } from '../ui.js';
import { todayStr, fmtDay, fmtLong, relDays, fmtDuration, fmtTime, addDays, weekday, diffDays, at } from '../dates.js';
import * as wear from '../wear.js';
import { changeTo, keepLonger, keepUntil } from '../schedule.js';
import { plan } from '../notify.js';
import { isNative, haptic } from '../native.js';
import * as photos from '../photos.js';
import { openCapture } from '../capture.js';

const H = 3600000;

export function render() {
  const st = ctx.state;
  if (st.retainer) return retainer();
  const s = ctx.sched;
  if (!s) return '';
  const today = todayStr();
  return `
    <header class="between">
      <button class="pill" data-act="go" data-tab="schema">Skena ${s.curIdx + 1} / ${s.total}</button>
      <button class="iconbtn" data-act="upcoming" aria-label="Kommande påminnelser">${icon('bell')}</button>
    </header>
    ${lead(s)}
    ${s.changeDue ? dueCard(s) : ''}
    ${s.finished ? finishedCard() : ''}
    ${wearCard(st)}
    ${weekCard(st)}
    <div class="grid2" id="tiles">${tiles(st, s, today)}</div>`;
}

function lead(s) {
  if (s.finished) return `<h1 class="lead">Du har gått igenom <b>alla skenor</b>. Snyggt jobbat!</h1>`;
  const nextN = s.next ? s.next.idx + 1 : null;
  if (s.changeDue) {
    return `<h1 class="lead">Dags att byta till <b>skena ${nextN}</b>${s.overdueDays ? `, <b class="nowrap">${s.overdueDays} ${s.overdueDays === 1 ? 'dag' : 'dagar'} sent</b>` : ''}.</h1>`;
  }
  if (!s.next) {
    return `<h1 class="lead">Din <b>sista skena</b>, klar <b class="nowrap">${relDays(s.daysToChange)}</b>.</h1>`;
  }
  return `<h1 class="lead">Byt till <b>skena ${nextN}</b> <b class="nowrap">${relDays(s.daysToChange)}</b>, ${esc(fmtDay(s.next.start))}.</h1>`;
}

function dueCard(s) {
  return `<section class="card warn">
    <div class="row"><span class="badge warn">${icon('swap')}</span>
      <div><div class="title">Skena ${s.next.idx + 1} väntar</div>
      <div class="small muted">Ta gärna foton innan du byter, så syns framstegen.</div></div></div>
    <button class="btn block" data-act="photo-change">${icon('camera', 18)} Ta foton och byt</button>
    <div class="grid2">
      <button class="btn ghost small" data-act="change-now">Jag har bytt</button>
      <button class="btn ghost small" data-act="keep">Behåll längre</button>
    </div></section>`;
}

function finishedCard() {
  return `<section class="card">
    <p class="soft">Efter skenorna brukar man använda en retainer, oftast på natten. Appen kan påminna dig om den.</p>
    <button class="btn block" data-act="start-retainer">${icon('moon', 18)} Starta retainerfasen</button></section>`;
}

function wearCard(st) {
  const today = todayStr();
  const d = wear.day(st, today) || { worn: 0, out: 0, span: 0 };
  const o = wear.currentOut(st);
  const budget = (24 - st.settings.wearGoal) * H;
  const outPct = Math.min(1, d.out / budget);
  const budgetLine = `<div class="col" style="gap:8px">
      <div class="between small"><span class="muted">Tid ute idag</span><span class="num ${d.out > budget ? '' : 'soft'}" style="${d.out > budget ? 'color:var(--warn)' : ''}">${fmtDuration(d.out)} av ${fmtDuration(budget)}</span></div>
      <div class="bar"><div style="width:${(outPct * 100).toFixed(1)}%;${d.out > budget ? 'background:var(--warn)' : ''}"></div></div></div>`;

  if (o) {
    const mins = Date.now() - o.s;
    return `<section class="card" aria-live="polite">
      <div class="row" style="gap:16px">
        ${ring(Math.min(1, mins / (st.settings.outMinutes * 60000)), { label: fmtDuration(mins, { short: true }), sub: 'ute' })}
        <div class="col" style="flex:1;min-width:0;gap:10px">
          <div><div class="label">Skenan är ute</div><div class="big num">sedan ${fmtTime(o.s)}</div>
          <div class="small muted">Borsta tänderna och skölj skenan innan den åker in igen.</div></div>
        </div>
      </div>
      <button class="btn block" data-act="put-in">${icon('check', 18, 2)} Sätt i skenan</button>
      ${budgetLine}</section>`;
  }
  const pct = d.span ? d.worn / d.span : 0;
  return `<section class="card">
    <div class="row" style="gap:16px">
      ${ring(pct, { label: `${Math.round(pct * 100)}%`, sub: 'av dagen' })}
      <div class="col" style="flex:1;min-width:0;gap:10px">
        <div><div class="label">Bärtid idag</div><div class="big num">${fmtDuration(d.worn, { short: true })}</div>
        <div class="small muted">I sedan ${fmtTime(wear.inSince(st) || Date.now())}</div></div>
        <button class="btn small" data-act="take-out">${icon('timer', 18, 2)} Ta ut skenan</button>
      </div>
    </div>
    ${budgetLine}</section>`;
}

function weekCard(st) {
  // Bara hela dagar: dagen som pågår visas i kortet ovanför och skulle annars se ut som ett ras.
  const days = wear.lastDays(st, 8).slice(0, 7);
  const vals = days.map((d) => (d.worn == null || d.partial ? null : d.worn / H));
  if (vals.filter((v) => v != null).length < 2) {
    return `<section class="card tight"><div class="row" style="gap:12px"><span class="badge">${icon('timer', 18)}</span>
      <p class="small muted" style="margin:0">Kurvan över veckans bärtid visas när du har två hela dagar. Tryck på Ta ut skenan varje gång du tar ut den, så blir den rätt.</p></div></section>`;
  }
  const avg = wear.average(st, 7);
  const labels = days.map((d, i) => (i === 6 ? 'Igår' : weekday(d.date)));
  return `<button class="card" data-act="go" data-tab="logg" style="gap:10px">
    <div class="between"><span class="title">Bärtid, senaste veckan</span>
      ${avg != null ? `<span class="chip">Snitt ${fmtDuration(avg, { short: true })}</span>` : `<span class="chip grey">Mål ${st.settings.wearGoal} t</span>`}</div>
    <div style="position:relative">
      <span class="small muted" style="position:absolute;left:4px;top:${goalTop(st.settings.wearGoal) - 22}px">mål ${st.settings.wearGoal} t</span>
      ${curve(vals, { goal: st.settings.wearGoal, labels })}
      ${curveDot(vals)}
    </div>
    <div class="between small muted" style="padding:0 2px">${labels.map((l, i) => `<span style="${i === 6 ? 'color:#fff' : ''}">${l[0].toUpperCase() + l.slice(1)}</span>`).join('')}</div>
  </button>`;
}
const goalTop = (g) => 100 - ((g - 16) / 8) * 86 - 4;

function tiles(st, s, today) {
  const out = [];
  // Tuggkuddar de första dagarna.
  if (s.dayOf <= st.settings.chewieDays) {
    const n = st.chewies[today] || 0;
    const goal = st.settings.chewieTimes.length;
    out.push(tile('chew', 'chewie', 'Tuggkuddar', n >= goal ? 'Klart för idag' : `${n} av ${goal} idag. Tryck efter varje.`));
  }
  // Rengöring.
  out.push(tile('drop', 'clean-tips', 'Rengör skenan', nextClean(st)));
  // Foton.
  out.push(tile('camera', 'photo-current', 'Foton', '<span data-photo-status>Skena ' + (s.curIdx + 1) + '</span>'));
  // Besök.
  const appt = st.appointments.filter((a) => a.date >= today).sort((a, b) => (a.date < b.date ? -1 : 1))[0];
  if (appt) out.push(tile('calendar', 'go', esc(appt.title || 'Besök'), `${esc(fmtDay(appt.date))}${appt.time ? ' ' + esc(appt.time) : ''}`, 'schema'));
  // Hur känns det?
  if (out.length < 4) {
    const note = st.notes[s.curIdx];
    out.push(tile('heart', 'go', 'Hur känns skenan?', note?.sore ? `Ömhet ${note.sore} av 5` : 'Skriv en anteckning', 'logg'));
  }
  return out.slice(0, 4).join('');
}

const tile = (ic, act, t, sub, tab) =>
  `<button class="tile" data-act="${act}"${tab ? ` data-tab="${tab}"` : ''}><span class="badge">${icon(ic, 18)}</span><span style="min-width:0"><span class="t" style="display:block">${t}</span><span class="s" style="display:block">${sub}</span></span></button>`;

function nextClean(st) {
  const now = new Date();
  const times = [...st.settings.cleanTimes].sort();
  const t = times.find((x) => at(todayStr(), x) > now);
  return t ? `Kl ${t}` : `Imorgon kl ${times[0]}`;
}

function retainer() {
  const st = ctx.state;
  const today = todayStr();
  const nights = st.retainerNights || {};
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  return `
    <header class="between"><span class="pill">Retainerfas</span>
      <button class="iconbtn" data-act="upcoming" aria-label="Kommande påminnelser">${icon('bell')}</button></header>
    <h1 class="lead">Retainern i <b>natt</b>, kl <b>${esc(st.retainer.time)}</b>.</h1>
    <section class="card">
      <div class="title">Senaste två veckorna</div>
      <div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:8px">
        ${days.map((d) => `<div class="col" style="align-items:center;gap:4px"><span style="width:30px;height:30px;border-radius:10px;display:flex;align-items:center;justify-content:center;${nights[d] ? 'background:var(--green);color:var(--green-ink)' : 'background:var(--teal);color:var(--muted)'}">${nights[d] ? icon('check', 16, 2.4) : ''}</span><span class="small muted">${weekday(d)}</span></div>`).join('')}
      </div>
      <button class="btn block" data-act="retainer-night">${nights[today] ? 'Ångra för i natt' : 'Jag har retainern i natt'}</button>
    </section>
    <section class="card tight"><p class="small muted">Retainerfas sedan ${esc(fmtLong(st.retainer.since))}. Ändra tiden under Mer.</p></section>`;
}

export async function mounted() {
  const s = ctx.sched;
  const el = document.querySelector('[data-photo-status]');
  if (!s || !el) return;
  const mine = (await photos.all()).filter((p) => p.idx === s.curIdx);
  el.textContent = mine.length ? `${mine.length} ${mine.length === 1 ? 'foto' : 'foton'} av skena ${s.curIdx + 1}` : `Inga foton av skena ${s.curIdx + 1} än`;
}

register({
  go: ({ tab }) => go(tab),
  'take-out': () => {
    haptic();
    set(wear.takeOut(ctx.state));
    toast('Skenan är ute. Tiden räknas.');
  },
  'put-in': () => {
    haptic('MEDIUM');
    const o = wear.currentOut(ctx.state);
    set(wear.putIn(ctx.state));
    if (o && Date.now() - o.s >= 60000) toast(`Bra! Ute i ${fmtDuration(Date.now() - o.s)}.`);
  },
  'change-now': async () => {
    const s = ctx.sched;
    if (!s.next) return;
    const ok = await confirmSheet({ title: `Byt till skena ${s.next.idx + 1} idag?`, text: 'Resten av schemat räknas från idag.', ok: 'Ja, jag har bytt' });
    if (!ok) return;
    doChange(s.next.idx);
  },
  'photo-change': () => {
    const s = ctx.sched;
    if (!s.next) return;
    openCapture({
      idx: s.next.idx,
      title: `Foton inför skena ${s.next.idx + 1}`,
      onDone: async (count) => {
        if (await confirmSheet({ title: `Byt till skena ${s.next.idx + 1} nu?`, text: count ? `${count} foton sparade.` : '', ok: 'Ja, byt nu', cancel: 'Inte än' })) doChange(s.next.idx);
      },
    });
  },
  'photo-current': () => go('foton'),
  keep: () => keepSheet(),
  'keep-days': ({ d }) => {
    const s = ctx.sched;
    set(keepLonger(ctx.state, s.curIdx, Number(d)));
    closeSheet();
    toast(`Nästa byte flyttat till ${fmtDay(ctx.sched.next?.start || ctx.sched.current.plannedEnd)}`);
  },
  'keep-date': () => {
    const v = document.getElementById('keep-date')?.value;
    if (!v) return;
    set(keepUntil(ctx.state, ctx.sched, v));
    closeSheet();
    toast(`Nästa byte flyttat till ${fmtDay(v)}`);
  },
  chewie: () => {
    const today = todayStr();
    haptic();
    set((st) => ({ ...st, chewies: { ...st.chewies, [today]: (st.chewies[today] || 0) + 1 } }));
  },
  'clean-tips': () => openSheet(`
    <h2 class="h2">Rengöra skenan</h2>
    <div class="list soft">
      <div><span class="badge">${icon('drop', 18)}</span><span>Borsta skenan mjukt med kallt eller ljummet vatten, morgon och kväll.</span></div>
      <div><span class="badge">${icon('alert', 18)}</span><span>Inte varmt vatten. Skenan kan slå sig.</span></div>
      <div><span class="badge">${icon('tooth', 18)}</span><span>Borsta tänderna efter mat innan skenan åker in igen, annars stängs mat in mot tänderna.</span></div>
      <div><span class="badge">${icon('shield', 18)}</span><span>Lägg skenan i etuiet när den är ute. Servetter är den vanligaste orsaken till att skenor slängs.</span></div>
      <div><span class="badge">${icon('chew', 18)}</span><span>Drick bara vatten med skenan i. Färgade och söta drycker kan missfärga den och skada tänderna.</span></div>
    </div>
    <p class="small muted">Följ alltid det din tandläkare säger.</p>
    <button class="btn ghost block" data-act="close-sheet">Stäng</button>`, { label: 'Rengöra skenan' }),
  upcoming: () => {
    // Rengöringen upprepas varje dag; visa bara de två närmaste så att resten syns.
    let cleans = 0;
    const list = plan(ctx.state).filter((n) => !n.title.startsWith('Rengör') || cleans++ < 2).slice(0, 12);
    openSheet(`
      <h2 class="h2">Kommande påminnelser</h2>
      ${!isNative() ? '<p class="small" style="color:var(--warn)">Påminnelser skickas bara i iPhone-appen.</p>' : ''}
      ${list.length ? `<div class="list">${list.map((n) => `<div><span class="num small muted" style="width:92px;flex-shrink:0">${esc(fmtDay(todayStr(n.at)))}<br>${fmtTime(n.at.getTime())}</span><span><span class="title" style="display:block;font-size:14px">${esc(n.title)}</span><span class="small muted">${esc(n.body)}</span></span></div>`).join('')}</div>` : '<p class="muted">Inga påminnelser är inlagda.</p>'}
      <button class="btn ghost block" data-act="go-settings">Ändra påminnelser</button>`, { label: 'Kommande påminnelser' });
  },
  'go-settings': () => { closeSheet(); go('mer'); },
  'start-retainer': async () => {
    const ok = await confirmSheet({ title: 'Starta retainerfasen?', text: 'Appen påminner dig varje kväll om att sätta i retainern. Schemat för skenorna finns kvar.', ok: 'Starta' });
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

function doChange(idx) {
  haptic('MEDIUM');
  set(changeTo(ctx.state, idx, todayStr()));
  toast(`Skena ${idx + 1} är i. Lycka till!`);
}

function keepSheet() {
  const s = ctx.sched;
  const base = s.next ? s.next.start : s.current.plannedEnd;
  openSheet(`
    <h2 class="h2">Behåll skena ${s.curIdx + 1} längre</h2>
    <p class="soft">Alla kommande byten flyttas lika många dagar. Nästa byte är nu ${esc(fmtDay(base))}.</p>
    <div class="grid2">
      ${[1, 2, 3, 7].map((d) => `<button class="btn ghost" data-act="keep-days" data-d="${d}">+${d} ${d === 1 ? 'dag' : 'dagar'}</button>`).join('')}
    </div>
    <div class="field"><label for="keep-date">Eller välj datum för nästa byte</label>
      <input class="input" type="date" id="keep-date" min="${addDays(s.current.start, 1)}" value="${addDays(base, 1)}"></div>
    <button class="btn block" data-act="keep-date">Flytta till datumet</button>
    ${(ctx.state.extra[s.curIdx] || 0) > 0 ? `<button class="btn ghost block" data-act="keep-days" data-d="${-(ctx.state.extra[s.curIdx])}">Återställ till ursprungligt datum</button>` : ''}`, { label: 'Behåll längre' });
}
