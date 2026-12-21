import { reversible, tr } from '../changes.js';
import { activeBreak, returnBy } from '../routine.js';
import { budget as pauseBudget, pauseTools, hero, checklist, celebrateProgress } from '../studio.js';
// Idag: nästa byte, bärtid med knapp för att ta ut och sätta i skenan, veckans kurva och dagens att göra.

import { ctx, set, go, register } from '../core.js';
import { esc, icon, openSheet, closeSheet, toast, confirmSheet } from '../ui.js';
import { todayStr, fmtDay, fmtLong, relDays, fmtDuration, fmtTime, addDays, weekday, parseDate, at } from '../dates.js';
import * as wear from '../wear.js';
import { keepLonger, keepUntil, resume } from '../schedule.js';
import { dayStatus, streak } from '../calendar.js';
import { plan, reschedule } from '../notify.js';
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
  const evening=new Date().getHours()>=17;
  return `
    <header class="top-bar"><div><div class="date-kicker">${esc(fmtLong(todayStr()))}</div><h1 class="h2">${t('Idag')}</h1></div>
      <div class="row" style="gap:8px"><button class="pill" data-act="go" data-tab="schema">${t`Skena ${s.curIdx + 1} / ${s.total}`}</button>
      <button class="iconbtn" data-act="upcoming" aria-label="${t('Kommande påminnelser')}">${icon('bell', 20)}</button></div>
    </header>
    <div class="change-summary">${lead(s)}<div class="route"><i style="width:${100*s.progress}%"></i></div></div>
    ${s.paused || s.changeDue || s.finished ? `<button class="btn ghost small" data-act="status-options">${s.paused?t('Fortsätt behandlingen'):s.finished?t('Starta retainerfasen'):tr('Dags att byta skena','Change aligner')}</button>` : ''}
    ${wearCard(st)}
    <div class="grid2">${shortcuts(st).map(k=>`<button class="btn ghost small" data-act="${k}">${k==='routines' && evening?tr('Kvällsrutin','Evening routine'):choices()[k]}</button>`).join('')}</div>`;
}

function choices() {
  return {
    routines:tr('Rutiner','Routines'), insights:tr('Statistik','Statistics'),
    timeline:t('Dagens tidslinje'), 'clean-tips':tr('Tandborstning','Brushing'),
    chewie:t('Tuggkuddar'), capture:t('Foton'), journal:tr('Anteckning','Note')
  };
}
function shortcuts(st) {
  const keys=st.settings.shortcuts;
  return Array.isArray(keys) && keys.length===2 && keys.every(k=>Object.hasOwn(choices(),k)) ? keys : ['routines','insights'];
}
register({
  'status-options':()=>{
    const s=ctx.sched;
    openSheet(s.paused?pausedCard(s):s.finished?finishedCard():dueCard(s));
  },
  insights:()=>go('logg'),
  routines:()=>{
    const st=ctx.state;
    const panel=openSheet(`${new Date().getHours()>=17 && !st.retainer?'<button class="btn" data-act="routine" data-key="brush">'+tr('Ta ut och borsta','Remove and brush')+'</button>':''}${hero(ctx.sched,st)}<div class="grid2" id="tiles">${tiles(st,ctx.sched,todayStr())}</div>
      ${weekCard(st)}<button class="btn ghost" data-act="week-report">${t('Din veckorapport')}</button>
      <button class="btn ghost" data-act="shortcuts">${tr('Ändra snabbval','Edit shortcuts')}</button>`);
    mounted();
    panel.addEventListener('click',e=>{if(e.target.closest('[data-act]')) closeSheet();});
  },
  shortcuts:()=>{
    const panel=openSheet(`<h2 class="h2">${tr('Snabbval på Idag','Today shortcuts')}</h2>
      ${shortcuts(ctx.state).map((current,i)=>`<label class="field">${i+1}<select class="input">${Object.entries(choices()).map(([k,v])=>`<option value="${k}" ${k===current?'selected':''}>${v}</option>`).join('')}</select></label>`).join('')}
      <button class="btn" data-save>${t('Spara')}</button>`);
    panel.querySelector('[data-save]').onclick=()=>{
      const keys=Array.from(panel.querySelectorAll('select'),el=>el.value);
      if(keys[0]===keys[1])return toast(tr('Välj två olika snabbval','Choose two different shortcuts'));
      closeSheet();
      set(st=>({...st,settings:{...st.settings,shortcuts:keys}}));
    };
  },
  'pause-options':()=>openSheet(pauseTools(ctx.state)),
  'correct-return':()=>{
    const o=wear.currentOut(ctx.state);
    if(!o)return;
    const now=Date.now();
    const panel=openSheet(`<h2 class="h2">${tr('Redan satt tillbaka skenan?','Already put it back?')}</h2>
      ${[15,30].filter(m=>now-o.s>=(m+1)*60000).map(m=>`<button class="btn ghost" data-back="${m}">${m} min · ${fmtTime(now-m*60000)}</button>`).join('')}
      <label class="field">${tr('Välj klockslag','Choose time')}<input type="datetime-local" class="input" value="${todayStr()}T${fmtTime(now)}"></label>
      <button class="btn" data-back="">${t('Spara')}</button>
      <button class="btn ghost" data-act="close-sheet">${tr('Fortfarande ute','Still out')}</button>`);
    panel.querySelectorAll('[data-back]').forEach(btn=>btn.onclick=()=>{
      const end=btn.dataset.back?now-Number(btn.dataset.back)*60000:new Date(panel.querySelector('input').value).getTime();
      if(wear.currentOut(ctx.state)!==o)return closeSheet();
      if(!(end>=o.s+60000 && end<=Date.now()))return toast(tr('Välj en tid under pausen, minst en minut efter start.','Choose a time during the break, at least one minute after it started.'));
      closeSheet();
      reversible(wear.putIn(ctx.state,end),()=>t('Sparat')+' · '+fmtTime(end));
    });
  }
});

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

function clock(ms) {
  const sec=Math.max(0,Math.floor(ms/1000));
  return [Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(n=>String(n).padStart(2,'0')).join(':');
}
export function tick(){
  const el=document.querySelector('[data-elapsed]');
  if(el)el.textContent=clock(Date.now()-Number(el.dataset.elapsed));
}

function wearCard(st) {
  const today = todayStr();
  const d = wear.day(st, today) || { worn: 0, out: 0, span: 0 };
  const o = wear.currentOut(st);
  const goal = st.settings.wearGoal * H;
  const now = Date.now();
  const b = activeBreak(st);
  const due = returnBy(st,now);
  const pct = Math.max(0, Math.min(1, o ? (now-o.s)/Math.max(1,b?b.finish-o.s:st.settings.outMinutes*60000) : d.worn / goal));
  const angle = pct * Math.PI * 2;
  const left = Math.max(0, goal - d.worn);
  const end = Date.now() + left;
  const firstDay = st.wearSince > parseDate(today).getTime();
  const eta = !left ? t('Dagens mål är nått!') : todayStr(new Date(end)) === today
    ? t`Målet nås kl ${fmtTime(end)} utan fler pauser` : firstDay ? t`Första dagen räknas från ${fmtTime(st.wearSince)}` : t`${fmtDuration(left)} kvar till målet`;
  const overdue=o && now>=(b?.finish ?? (o.s+st.settings.outMinutes*60000));
  const hint = !due && firstDay ? tr('Första dagen · ','First day · ')+fmtDuration(Math.max(0,(24-st.settings.wearGoal)*H-d.out))+tr(' paustid kvar',' break time left') : !due ? tr('Ingen paustid kvar','No break time left') : due>=parseDate(addDays(today,1)).getTime() ? tr('Målet är nått','Goal reached') : tr('Sätt tillbaka senast ','Put back by ')+fmtTime(due);
  return `<section class="dial-card ${o?'outside':''}">
    <button class="dial-link" data-act="timeline" title="${t('Visa dagens tidslinje')}">
      <svg viewBox="0 0 220 220" aria-hidden="true">
        <circle cx="110" cy="110" r="105" fill="none" stroke="var(--muted)" stroke-opacity=".52" stroke-width="4" stroke-dasharray="1 9.996"/>
        <circle cx="110" cy="110" r="94" fill="none" stroke="var(--track)" stroke-width="11"/>
        <circle cx="110" cy="110" r="94" fill="none" stroke="var(--green)" stroke-width="11" stroke-linecap="round" stroke-dasharray="${590.62*pct} 592" transform="rotate(-90 110 110)"/>
        <circle cx="${110+94*Math.sin(angle)}" cy="${110-94*Math.cos(angle)}" r="3" fill="var(--green-ink)"/>
      </svg>
      <span class="dial-text"><span class="date-kicker">${o?t('Skenan är ute'):t('Bärtid idag')}</span>
      <strong class="num" ${o?'data-elapsed="'+o.s+'"':''}>${o?clock(now-o.s):fmtDuration(d.worn,{short:true})}</strong>
      <span class="small soft">${o?t`sedan ${fmtTime(o.s)}`:Math.floor(pct*100)+'% · '+fmtDuration(goal)}</span>
      <span class="in-since">${o?(b?fmtDuration(Math.max(0,b.finish-now))+' '+tr('kvar','left'):''):t`I sedan ${fmtTime(wear.inSince(st) || now)}`}</span></span>
    </button>
    <div class="small soft eta">${o?hint:eta}</div>
    ${o?`<div class="grid2"><button class="pill" data-act="pause-options">${b?(b.night?tr('Rengör skenan','Clean aligner'):tr('Paus till ','Break until ')+fmtTime(b.finish)):tr('Välj paus','Choose break')}</button>
      <button class="pill ${overdue?'late':''}" data-act="correct-return">${tr('Redan i?','Already in?')}</button></div>`:pauseBudget(st)}
    <button class="btn block" data-act="${o?'put-in':'take-out'}">${icon(o?'check':'timer',19)} ${o?t('Sätt i skenan'):t('Ta ut skenan')}</button>
  </section>`;
}

function timeline() {
  const st = ctx.state;
  const now = Date.now();
  const start = parseDate(todayStr()).getTime();
  const end = parseDate(addDays(todayStr(),1)).getTime();
  const pos = ms => (ms-start)*100/(end-start);
  const from = Math.max(start, st.wearSince || start);
  const rows = st.out.filter(o => (o.e ?? now)>from && o.s<now)
    .map(o => ({a:Math.max(from,o.s), b:Math.min(now,o.e ?? now), active:o.e == null}))
    .sort((a,b)=>a.a-b.a);
  const label = t('Dagens tidslinje');
  const bar = (a,b,color) => `<i style="left:${pos(a)}%;width:${pos(b)-pos(a)}%;background:var(--${color})"></i>`;
  openSheet(`<div class="between"><h2 class="h2">${label}</h2><button class="iconbtn" data-act="close-sheet" aria-label="${t('Stäng')}">${icon('close',18)}</button></div>
    <div class="time-track">${bar(from,now,'green')}${rows.map(o=>bar(o.a,o.b,'warn')).join('')}</div>
    <div class="between small muted">${[0,6,12,18,24].map(h=>`<span>${h===24?'24':fmtTime(at(todayStr(),String(h).padStart(2,'0')+':00').getTime())}</span>`).join('')}</div>
    <div class="between"><span class="title">${t('Tid ute idag')}</span><span class="chip">${fmtDuration(rows.reduce((sum,o)=>sum+o.b-o.a,0))}</span></div>
    ${rows.reverse().map(o=>`<div class="between num"><span class="soft">${fmtTime(o.a)} – ${o.active?t('Nu'):fmtTime(o.b)}</span><b>${fmtDuration(o.b-o.a)}</b></div>`).join('') || `<p class="muted">${t('Inga pauser registrerade idag.')}</p>`}
    <button class="btn ghost" data-act="history">${t('Öppna loggen')}</button>`, {label});
}

function weeklyInsights() {
  const st = ctx.state;
  const days = wear.lastDays(st,15).slice(0,-1);
  const groups = [days.slice(7), days.slice(0,7)];
  const label = t('Veckojämförelse');
  openSheet(`<h2 class="h2">${label}</h2>
  <p class="small muted">${t('Snittet räknas på hela dagar. Idag ingår inte.')}</p>
  ${groups.map(group=>{
    const tracked = group.filter(d=>d.worn != null && !d.partial);
    const avg = tracked.length ? tracked.reduce((sum,d)=>sum+d.worn,0)/tracked.length : null;
    const met = tracked.filter(d=>d.worn>=st.settings.wearGoal*H).length;
    return `<section class="card tight"><div class="between"><span class="small soft">${esc(fmtDay(group[0].date))} – ${esc(fmtDay(group[6].date))}</span><b>${avg==null?'—':fmtDuration(avg)}</b></div>
      <div class="trend">${group.map(d=>`<span><i style="height:${d.partial||d.worn==null?0:Math.min(100,d.worn/(24*H)*100)}%;background:var(--${d.worn>=st.settings.wearGoal*H?'green':'muted'})"></i></span>`).join('')}</div>
      <div class="small soft">${tracked.length?t`Målet nått ${met} av ${tracked.length} dagar`:t('Inga hela dagar ännu.')}</div></section>`;
  }).join('')}
  <button class="btn ghost" data-act="close-sheet">${t('Stäng')}</button>`, {label});
}
register({ timeline, 'weekly-insights':weeklyInsights });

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
  return `<button class="card" data-act="weekly-insights" style="gap:12px;text-align:left">
    <div class="between"><span class="title">${t('Senaste veckan')} ${icon('chevron',14)}</span>
      ${avg != null ? `<span class="chip">${t`Snitt ${fmtDuration(avg, { short: true })}`}</span>` : ''}</div>
    <div class="week-dots">${stats.map((x) => `<span class="col" style="align-items:center;gap:6px">
      <span class="cal-day ${x.status} ${x.level || ''} ${x.d === today ? 'is-today' : ''}" style="--p:${Math.round((x.pct || 0) * 100)}">${x.d.slice(8).replace(/^0/, '')}</span>
      <span class="small muted">${esc(weekday(x.d).slice(0, getLang() === 'en' ? 1 : 2).replace(/^./, (c) => c.toUpperCase()))}</span></span>`).join('')}</div>
    <div class="between small muted"><span>${n ? t`${tn(n, 'dag', 'dagar')} i rad med målet nått` : t`Mål ${st.settings.wearGoal} t om dagen`}</span><span class="row" style="gap:4px;color:var(--accent)">${t('Veckojämförelse')} ${icon('chevron', 14)}</span></div>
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
  celebrateProgress();
  const s = ctx.sched;
  const el = document.querySelector('[data-photo-status]');
  if (!s || !el) return;
  const n = new Set((await photos.all()).filter(p=>p.idx===s.curIdx).map(p=>p.angle)).size;
  el.textContent = n+'/5 · '+t('Skena')+' '+(s.curIdx+1);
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
  go: ({ tab }) => {closeSheet();go(tab);},
  'take-out': () => {
    haptic();
    reversible(wear.takeOut(ctx.state),()=>t('Skenan är ute'));
  },

  resume: () => {
    closeSheet();
    haptic('MEDIUM');
    set((st) => resume(st));
    toast(t('Behandlingen fortsätter. Schemat är flyttat.'));
  },
  'put-in': () => {
    haptic('MEDIUM');
    reversible(wear.putIn(ctx.state),()=>t('Sparat')+' · '+fmtTime(Date.now()));
    if (isNative()) reschedule(ctx.state);
  },
  'change-now': async () => {
    const s = ctx.sched;
    if (!s.next) return;
    checklist(s.next.idx);
  },
  'photo-change': () => {
    const s = ctx.sched;
    if (!s.next) return;
    closeSheet();
    openCapture({
      idx: s.next.idx,
      title: t`Foton inför skena ${s.next.idx + 1}`,
      onDone: async (count) => {
        checklist(s.next.idx,count);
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
    toast(t("Tuggkuddar")+" ✓");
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
