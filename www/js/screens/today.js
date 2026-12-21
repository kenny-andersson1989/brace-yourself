import { reversible, tr } from '../changes.js';
import { activeBreak, returnBy } from '../routine.js';
import { budget as pauseBudget, chooseDuration, checklist, celebrateProgress } from '../studio.js';
// Idag: nästa byte, bärtid med knapp för att ta ut och sätta i skenan, dagens tidslinje.

import { ctx, set, go, register } from '../core.js';
import { esc, icon, openSheet, closeSheet, toast, confirmSheet } from '../ui.js';
import { todayStr, fmtDay, fmtLong, relDays, fmtDuration, fmtTime, addDays, weekday, parseDate, at } from '../dates.js';
import * as wear from '../wear.js';
import { keepLonger, keepUntil, resume } from '../schedule.js';
import { dayStatus } from '../calendar.js';
import { plan, reschedule } from '../notify.js';
import { isNative, haptic } from '../native.js';
import { openCapture } from '../capture.js';
import { t, tn } from '../i18n.js';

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
  return `
    <header class="top-bar"><div><div class="date-kicker">${esc(fmtLong(todayStr()))}</div><h1 class="h2">${t('Idag')}</h1></div>
      <button class="iconbtn" data-act="upcoming" aria-label="${t('Kommande påminnelser')}">${icon('bell', 20)}</button>
    </header>
    ${changeSummary(s)}
    ${wearCard(st)}
    ${dayStrip(st)}`;
}

register({
  'status-options':()=>{
    const s=ctx.sched;
    if(s.paused || s.finished)openSheet(s.paused?pausedCard(s):finishedCard());
    else if(s.next)checklist(s.next.idx);
  },
});

function changeSummary(s) {
  const special=s.paused || s.changeDue || s.finished;
  const day=Math.max(1,Math.min(s.dayOf,s.curLength));
  const when=s.paused?s.paused.since:s.next?.start || s.finishDate;
  let caption=s.next?t('Nästa byte')+' '+relDays(s.daysToChange):t('Sista skenan klar');
  if (s.paused) caption=tr('Pausad sedan','Paused since');
  else if (s.finished) caption=t('Starta retainerfasen');
  else if (s.changeDue) caption=tr('Byt till skena ','Switch to aligner ')+(s.next.idx+1);
  return `<button class="change-summary" data-act="${special?'status-options':'go'}" data-tab="schema">
    <span class="between"><b>${t`Skena ${s.curIdx+1} / ${s.total}`}</b>
      <span class="small soft">${t`Dag ${day} av ${s.curLength}`}</span></span>
    <span class="route"><i style="width:${100*day/s.curLength}%"></i></span>
    <span class="between small"><span class="${special?'highlight':'soft'}">${caption}</span>
      <span class="row">${esc(fmtDay(when))} ${icon('chevron',14)}</span></span>
  </button>`;
}

function pausedCard(s) {
  return `<section class="card">
    <p class="soft">${t('Schemat står still. När du fortsätter flyttas nästa byte och alla efter lika många dagar som pausen varade.')}</p>
    <span class="small muted">${t`${tn(s.paused.days, 'dag', 'dagar')} hittills.`}</span>
    <button class="btn block" data-act="resume">${icon('play', 18)} ${t('Fortsätt behandlingen')}</button></section>`;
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
function countdown(finish,now) {
  return now>=finish?t('Pausen är slut'):clock(finish-now)+' '+tr('kvar','left');
}

export function tick(){
  const timer=document.querySelector('[data-finish]');
  if(timer)timer.textContent=countdown(Number(timer.dataset.finish), Date.now());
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
    ? tr('Mål kl ','Goal at ')+fmtTime(end) : firstDay ? t`Första dagen räknas från ${fmtTime(st.wearSince)}` : t`${fmtDuration(left)} kvar till målet`;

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
      <span class="dial-eta" ${b?'data-finish="'+b.finish+'"':''}>${o?(b?countdown(b.finish,now):''):eta}</span></span>
    </button>
    ${o?`<div class="between small"><span>${b?tr('Paus till ','Break until ')+fmtTime(b.finish):t('Skenan är ute')}</span>
      <b class="highlight">${b?.night?tr('Rengör skenan','Clean aligner'):hint}</b></div>`:pauseBudget(st)}
    <button class="btn block" data-act="${o?'put-in':'take-out'}">${icon(o?'check':'timer',19)} ${o?t('Sätt i skenan'):t('Ta ut skenan')}</button>
  </section>`;
}

function dayStrip(st, details=false) {
  const now=Date.now();
  const date=todayStr(new Date(now));
  const start=+parseDate(date), end=+parseDate(addDays(date,1));
  const from=Math.min(now,Math.max(start,st.wearSince||start));
  const pos=ms=>100*(ms-start)/(end-start);
  const rows=st.out.filter(o=>(o.e??now)>from && o.s<=now)
    .map(o=>({a:Math.max(from,o.s),b:Math.min(now,o.e??now),active:o.e==null}))
    .sort((a,b)=>a.a-b.a);
  const bar=(a,b,color)=>`<i style="left:${pos(a)}%;width:${pos(b)-pos(a)}%;background:${color}"></i>`;
  const track=`<span class="time-track" aria-hidden="true">${bar(from,now,'var(--green)')}${rows.map(o=>bar(o.a,o.b,'#ff9947')).join('')}</span>
    <span class="time-labels num">${[0,6,12,18,24].map(h=>{
      const hour=String(h).padStart(2,'0');
      const x=h===24?100:pos(+at(date,hour+':00'));
      return `<span style="left:${x}%">${hour}</span>`;
    }).join('')}</span>`;
  if(details)return {track,rows};
  const count=rows.length;
  return `<button class="day-strip" data-act="timeline">
    <span class="between"><b>${tr('Dagens bärtid','Today’s wear time')}</b>
      <span class="row small soft">${count} ${count===1?tr('paus','break'):tr('pauser','breaks')} ${icon('chevron',14)}</span></span>
    ${track}</button>`;
}

function timeline() {
  const {track,rows}=dayStrip(ctx.state,true);
  const label=t('Dagens tidslinje');
  openSheet(`<div class="between"><h2 class="h2">${label}</h2><button class="iconbtn" data-act="close-sheet" aria-label="${t('Stäng')}">${icon('close',18)}</button></div>
    ${track}
    <div class="between"><span class="title">${t('Tid ute idag')}</span><span class="chip">${fmtDuration(rows.reduce((sum,o)=>sum+o.b-o.a,0))}</span></div>
    ${rows.reverse().map(o=>`<div class="between num"><span class="soft">${fmtTime(o.a)} – ${o.active?t('Nu'):fmtTime(o.b)}</span><b>${fmtDuration(o.b-o.a)}</b></div>`).join('') || `<p class="muted">${t('Inga pauser registrerade idag.')}</p>`}
    <button class="btn" data-act="out-add">${t('Glömd tid ute')}</button>
    <button class="btn ghost" data-act="history">${tr('Historik','History')}</button>`, {label});
}

register({ timeline });

function retainer() {
  const st = ctx.state;
  const today = todayStr();
  const nights = st.retainerNights || {};
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  return `
    <header class="top-bar"><h1 class="h2">${t('Idag')}</h1>
      <div class="row" style="gap:8px"><span class="pill">${t('Retainerfas')}</span>
      <button class="iconbtn" data-act="upcoming" aria-label="${t('Kommande påminnelser')}">${icon('bell', 20)}</button></div></header>
    <span class="lead">${t`Retainern i <b>natt</b>, kl <b>${esc(st.retainer.time)}</b>.`}</span>
    <section class="card">
      <div class="title">${t('Senaste två veckorna')}</div>
      <div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:8px">
        ${days.map((d) => `<div class="col" style="align-items:center;gap:4px"><span style="width:30px;height:30px;border-radius:10px;display:flex;align-items:center;justify-content:center;${nights[d] ? 'background:var(--green);color:var(--green-ink)' : 'background:var(--teal);color:var(--muted)'}">${nights[d] ? icon('check', 16, 2.4) : ''}</span><span class="small muted">${weekday(d)}</span></div>`).join('')}
      </div>
      <button class="btn block" data-act="retainer-night">${nights[today] ? t('Ångra för i natt') : t('Jag har retainern i natt')}</button>
    </section>
    <section class="card tight"><p class="small muted">${t`Retainerfas sedan ${esc(fmtLong(st.retainer.since))}. Ändra tiden under Mer.`}</p></section>`;
}

export function mounted() { celebrateProgress(); }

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
  'take-out': chooseDuration,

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
      title: t('Ta foto')+' · '+t('Skena')+' '+(s.next.idx+1),
      onDone: async (count) => {
        checklist(s.next.idx,count);
      },
    });
  },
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
