import { goalText } from '../pauseDial.js';
export { unmountRing as unmount } from '../wearRing.js';
import { updateNumber } from '../motion.js';
import { reversible, tr } from '../changes.js';
import { activeBreak, returnBy, remaining } from '../routine.js';
import { chooseDuration, projection, checklist, celebrateProgress } from '../studio.js';
// Idag: nästa byte, bärtid med knapp för att ta ut och sätta i skenan, dagens tidslinje.

import { ctx, set, go, register } from '../core.js';
import { esc, icon, openSheet, closeSheet, toast, confirmSheet } from '../ui.js';
import { todayStr, fmtDay, fmtLong, relDays, fmtDuration, fmtTime, addDays, weekday, parseDate, at } from '../dates.js';
import { nextVisit } from '../calendar.js';
import * as wear from '../wear.js';
import { keepLonger, keepUntil, resume } from '../schedule.js';
import { glassRing, mountRing, tickRing } from '../wearRing.js';
import { plan, reschedule, reminderStatus } from '../notify.js';
import { isNative, haptic } from '../native.js';
import { t, tn } from '../i18n.js';

const H = 3600000;

function celebrateGoal(){
  const date=todayStr();
  if(ctx.state.seen?.goalDay===date)return false;
  set(st=>({...st,seen:{...st.seen,goalDay:date}}),{silent:true});
  haptic('MEDIUM');
  const label=document.querySelector('.dial-eta');
  if(label)label.textContent=t('Dagens mål är nått!');
  return true;
}

export function render() {
  const st = ctx.state;
  if (st.retainer) return retainer();
  const s = ctx.sched;
  if (!s) return '';
  return wearCard(st, s);
}

register({
  'status-options':()=>{
    const s=ctx.sched;
    if(s.paused || s.finished)openSheet(s.paused?pausedCard(s):finishedCard());
    else if(s.next)checklist(s.next.idx);
  },
});

function upcoming(st, s, now) {
  const visit = nextVisit(st, now);
  const change = s?.next && !s.paused && !s.finished;
  if (!visit && !change) return '';
  const today = todayStr(new Date(now));
  const tomorrow = addDays(today, 1);
  let caption;
  if (change) {
    const evening = s.next.plannedStart === today && st.settings.changeTime >= '17:00' &&
      +at(today, st.settings.changeTime) > now;
    caption = s.overdueDays ? tr(`Försenat byte till skena ${s.next.idx + 1}`, `Switch to aligner ${s.next.idx + 1} overdue`) : evening ? t`Byt till skena ${s.next.idx + 1} ikväll` : s.changeDue
      ? t`Dags att byta till skena ${s.next.idx + 1}` : t`Nästa byte ${relDays(s.daysToChange)}`;
  }
  return `<section class="overview-events" aria-label="${tr('Kommande','Upcoming')}">
    ${change ? `<button class="upcoming-row aligner-change ${s.changeDue ? 'highlight' : ''}" data-act="status-options">
      ${icon('tooth', 18)}<span>${esc(caption)}</span>
      <b>${esc(fmtDay(s.next.plannedStart))}</b></button>` : ''}
    ${visit ? `<button class="upcoming-row" data-act="${visit.date <= tomorrow ? 'prepare' : 'appt-edit'}" data-id="${esc(visit.id)}">
      ${icon('calendar', 18)}<span>${esc(visit.title || t('Tandläkarbesök'))}</span>
      <b>${esc(fmtDay(visit.date))}${visit.time ? ' · ' + esc(visit.time) : ''}</b></button>` : ''}
  </section>`;
}

function treatmentStatus(s) {
  if (s.paused) return `<button class="aligner-next highlight" data-act="status-options">
    ${tr('Pausad sedan','Paused since')} · ${esc(fmtDay(s.paused.since))}</button>`;
  if (s.finished) return `<button class="aligner-next highlight" data-act="status-options">
    ${t('Starta retainerfasen')}</button>`;
  return `<button class="aligner-next" data-act="go" data-tab="schema">
    ${tr('Sista skenan till','Final aligner until')} · ${esc(fmtDay(s.finishDate))}</button>`;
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
  return now>=finish?'+'+clock(now-finish):clock(finish-now+999);
}

export function tick(){
  tickRing(Date.now());
  const timer=document.querySelector('[data-finish]');
  if(timer){
    const now=Date.now(), finish=Number(timer.dataset.finish);
    updateNumber(timer,countdown(finish,now));
    if(now>=finish){
      document.querySelector('.dial-text .date-kicker').textContent=t('Pausen är slut');
      const status=document.querySelector('[data-projection]');
      if(status)status.textContent=t('Sätt i skenan igen.');
    }
  }
  const el=document.querySelector('[data-elapsed]');
  if(el)updateNumber(el,clock(Date.now()-Number(el.dataset.elapsed)));
}

function wearCard(st, s) {
  const today = todayStr();
  const d = wear.day(st, today) || { worn: 0, out: 0, span: 0 };
  const o = wear.currentOut(st);
  const goal = st.settings.wearGoal * H;
  const now = Date.now();
  const b = activeBreak(st);
  const due = returnBy(st,now);
  const firstDay = st.wearSince > parseDate(today).getTime();

  const extendedEnd = Math.max(now,b?.finish||0)+300000;
  const extension = !due && firstDay ? tr('Paus till ','Break until ')+fmtTime(extendedEnd) : o ? goalText(st,extendedEnd,now) : '';
  const hint = !due && firstDay ? tr('Första dagen · ','First day · ')+fmtDuration(remaining(st,now).left)+tr(' paustid kvar',' break time left') : !due ? tr('Ingen paustid kvar','No break time left') : due>=parseDate(addDays(today,1)).getTime() ? tr('Målet är nått','Goal reached') : tr('Sätt tillbaka senast ','Put back by ')+fmtTime(due);
  const showStatus = s.paused || s.finished || !s.next;
  const day = s.dayOf <= s.curLength ? t`Dag ${s.dayOf} av ${s.curLength}` : tr('Dag ', 'Day ') + s.dayOf;
  return `<section class="dial-card ${o?'outside':''}">
    <header class="top-bar overview-top">
      <h1 class="date-kicker">${esc(fmtLong(today))}</h1>
      <div class="current-aligner">
        <b>${t`Skena ${s.curIdx + 1}`}</b>
        <span>${day}</span>
      </div>
      <button class="iconbtn" data-act="upcoming" aria-label="${t('Kommande påminnelser')}">${icon('bell', 20)}</button>
    </header>
    ${showStatus ? treatmentStatus(s) : ''}
    <div class="overview-dial">
      <button class="dial-link" data-act="timeline" title="${t('Visa dagens tidslinje')}">
        ${glassRing({at:now,worn:d.worn,goal,clock:{since:st.wearSince,out:st.out.map(p=>[p.s,p.e??null])},start:o?.s||0,finish:b?.finish||0,interval:st.settings.outMinutes*60000})}
        <span class="dial-text"><span class="date-kicker">${b?(now>=b.finish?t('Pausen är slut'):tr('Paus kvar','Break remaining')):o?t('Skenan är ute'):t('Bärtid idag')}</span>
        <strong class="num" ${b?'data-finish="'+b.finish+'"':o?'data-elapsed="'+o.s+'"':''}>${b?countdown(b.finish,now):o?clock(now-o.s):fmtDuration(d.worn,{short:true})}</strong>
        <span class="small soft">${b?tr('Paus till ','Break until ')+fmtTime(b.finish):o?t`sedan ${fmtTime(o.s)}`:tr('av ','of ')+fmtDuration(goal)}</span>
        ${b?`<span class="dial-eta">${tr('Ute sedan ','Out since ')+fmtTime(o.s)}</span>`:''}
        ${o?'':`<span class="dial-budget">${tr('Paustid kvar idag','Break time left today')}: <span class="num">${fmtDuration(remaining(st,now).left)}</span></span>`}</span>
      </button>
    </div>
    ${o?`<div class="between small"><div class="pause-forecast"><span data-projection class="soft">${b?.night?tr('Rengör skenan · ','Clean aligner · '):''}${b ? b.finish>now ? tr('Efter pausen · ','After break · ')+projection(st,b.finish) : t('Sätt i skenan igen.') : hint}</span>
      <small>${tr('Med +5 min','With +5 min')} · ${extension}</small></div>
      <button class="pill extend" data-act="extend-break">+5 min</button></div>`:''}
    ${upcoming(st, s, now)}
    <button class="btn block" data-act="${o?'put-in':'take-out'}">${icon(o?'check':'timer',19)} ${o?t('Sätt i skenan'):t('Ta ut skenan')}</button>
  </section>`;
}

function dayStrip(st) {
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
  return {track,rows};
}

function timeline() {
  const {track,rows}=dayStrip(ctx.state);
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
    <header class="top-bar overview-top"><h1 class="date-kicker">${esc(fmtLong(today))}</h1>
      <div class="row" style="gap:8px"><span class="pill">${t('Retainerfas')}</span>
      <button class="iconbtn" data-act="upcoming" aria-label="${t('Kommande påminnelser')}">${icon('bell', 20)}</button></div></header>
    ${upcoming(st, null, Date.now())}
    <span class="lead">${t`Retainern i <b>natt</b>, kl <b>${esc(st.retainer.time)}</b>.`}</span>
    <section class="card">
      <div class="title">${t('Senaste två veckorna')}</div>
      <div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:8px">
        ${days.map((d) => `<div class="col" style="align-items:center;gap:4px"><span style="width:30px;height:30px;border-radius:10px;display:flex;align-items:center;justify-content:center;${nights[d] ? 'background:var(--green);color:var(--green-ink)' : 'background:var(--teal);color:var(--muted)'}">${nights[d] ? icon('check', 16, 2.4) : ''}</span><span class="small muted">${weekday(d)}</span></div>`).join('')}
      </div>
      <button class="btn block" data-act="retainer-night">${nights[today] ? t('Ångra för i natt') : t('Jag har retainern i natt')}</button>
    </section>
    <section class="card tight"><p class="small muted">${t`Retainerfas sedan ${esc(fmtLong(st.retainer.since))}. Ändra tiden under Inställningar.`}</p><button class="btn ghost" data-act="end-retainer">${tr('Återgå till skenbehandling','Return to aligner treatment')}</button></section>`;
}

export function mounted({first}={}) {
  celebrateProgress();
  mountRing(first,celebrateGoal);
}

// Tipsen öppnas bredvid påminnelsen. Tider ändras bara i Inställningar.
function cleanSheet() {
  openSheet(`
    <h2 class="h2">${t('Borsta och rengör')}</h2>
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
    haptic();
    reversible(wear.putIn(ctx.state),()=>t('Sparat')+' · '+fmtTime(Date.now()));
    if (isNative()) reschedule(ctx.state);
  },
  'change-now': async () => {
    const s = ctx.sched;
    if (!s.next) return;
    checklist(s.next.idx);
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
  'clean-tips': () => cleanSheet(),
  upcoming: () => {
    const status = reminderStatus();
    // Det som upprepas (rengöring, tid ute) visas bara två gånger var, så att resten syns.
    const seen = {};
    const list = plan(ctx.state).filter((n) => !['clean', 'out', 'chewies', 'retainer'].includes(n.kind) || (seen[n.kind] = (seen[n.kind] || 0) + 1) <= 2).slice(0, 12);
    openSheet(`
      <h2 class="h2">${t('Kommande påminnelser')}</h2>
      ${!isNative() ? `<p class="small" style="color:var(--warn)">${t('Påminnelser skickas bara i iPhone-appen.')}</p>` : ''}
      ${status === 'denied' ? `<p class="small soft">${tr('Notiser är avstängda i iPhones inställningar.', 'Notifications are turned off in iPhone Settings.')}</p>` : ''}
      ${status === 'failed' ? `<p class="small soft">${tr('Påminnelserna kunde inte uppdateras. Appen försöker igen när du öppnar den.', 'Could not update reminders. The app will retry when you open it.')}</p>` : ''}
      ${list.length ? `<div class="list">${list.map((n) => `<div><span class="num small muted" style="width:92px;flex-shrink:0">${esc(fmtDay(todayStr(n.at)))}<br>${fmtTime(n.at.getTime())}</span><span><span class="title" style="display:block;font-size:14px">${esc(n.title)}</span><span class="small muted">${esc(n.body)}</span></span></div>`).join('')}</div>` : `<p class="muted">${t('Inga påminnelser är inlagda.')}</p>`}
      <button class="btn ghost block" data-act="go-settings">${t('Ändra påminnelser')}</button>`, { label: t('Kommande påminnelser') });
  },
  'go-settings': () => {
    closeSheet();
    go('mer');
    document.getElementById('reminders')?.scrollIntoView({block:'start'});
  },
  'start-retainer': async () => {
    const early = !ctx.sched?.finished;
    const ok = await confirmSheet({ title: early ? tr('Starta retainerfasen i förtid?', 'Start the retainer phase early?') : t('Starta retainerfasen?'),
      text: early ? tr('Starta tidigt om din tandläkare har rekommenderat det. Bytespåminnelser pausas.', 'Start early if your dentist recommended it. Switch reminders are paused.')
        : t('Appen påminner dig varje kväll om att sätta i retainern. Schemat för skenorna finns kvar.'), ok: t('Starta') });
    if (!ok) return;
    set((st) => ({ ...st, retainer: { since: todayStr(), time: '21:30' }, retainerNights: st.retainerNights || {} }));
  },
  'end-retainer': async () => {
    if (!(await confirmSheet({ title: tr('Återgå till skenbehandling?', 'Return to aligner treatment?'),
      text: tr('Ditt skenschema visas igen. Registrerade retainernätter sparas.', 'Your aligner schedule returns. Logged retainer nights are kept.'),
      ok: tr('Återgå', 'Return') }))) return;
    set(st => ({ ...st, retainer: null, retainerPeriods: [...(st.retainerPeriods || []), { since: st.retainer.since, until: todayStr() }] }));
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
