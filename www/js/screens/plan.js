import { allMarks, describe } from '../trayMarks.js';
import { allowsMotion } from '../motion.js';
import { average } from '../wear.js';
import { tr } from '../changes.js';
// Schema: månadskalender med bärtid, byten och besök, nuvarande skena med åtgärder, besök,
// alla skenor med datum och behandlingens omgångar.

import { ctx, set, register } from '../core.js';
import { esc, icon, openSheet, closeSheet, toast, confirmSheet } from '../ui.js';
import { todayStr, fmtShort, fmtDay, fmtFull, fmtLong, relDays, diffDays, fmtDuration, fmtTime, parseDate, addDays, monthName, weekdayNames, validDay, validLocalTime, at } from '../dates.js';
import { dayStatus, dayEvents, monthGrid, monthOf, nextVisit } from '../calendar.js';
import { getLang } from '../i18n.js';
import { changeTo, keepUntil, pause, updatePhase, canUpdatePhase } from '../schedule.js';
import { addPhase, uid, validPhase } from '../store.js';
import { appointmentEvent, syncCalendar } from '../device.js';
import { haptic, plugin } from '../native.js';
import { t, tn } from '../i18n.js';

// Den första omgången heter Behandling i sparad data; den visas på valt språk.
export const phaseLabel = (name) => (name === 'Behandling' ? t('Behandling') : name);

export function render() {
  const st=ctx.state, s=ctx.sched;
  if(!s)return '';
  return `${calendarCard(st,s)}
    <div class="calendar-links">
      ${view.y!==monthOf(todayStr()).y || view.m!==monthOf(todayStr()).m ? `<button class="plain" data-act="cal-today">${t('Idag')}</button>` : ''}
      ${nextVisit(st)?.date<=addDays(todayStr(),1)?`<button class="plain" data-act="prepare">${tr('Inför besöket','Visit summary')}</button>`:''}
    </div>`;
}

export function visitSummary(id) {
  const st=ctx.state;
  const visit=st.appointments.find(a=>a.id===id) || nextVisit(st);
  const avg=average(st,7);
  const notes=Object.entries(st.notes).reverse().filter(([,n])=>n.text || n.fit || n.sore || allMarks(n).length);
  return `<div class="between"><h2 class="h2">${tr('Inför besöket','Visit summary')}</h2>
    <button class="iconbtn" data-act="close-sheet" aria-label="${t('Stäng')}">${icon('close')}</button></div>
    ${visit?`<button class="plain between" data-act="appt-edit" data-id="${esc(visit.id)}">${esc(visit.title||t('Tandläkarbesök'))} · ${fmtDay(visit.date)} ${esc(visit.time||'')} ${icon('chevron',15)}</button>`:''}
    ${visit ? clinicDetails(visit) : ''}
    <section class="card"><b>${t('Snitt 7 dagar')}</b>${avg==null?'—':fmtDuration(avg)}</section>
    <button class="card" data-act="questions"><span class="between"><b>${tr('Frågor till tandläkaren','Questions for the dentist')}</b>${icon('pencil',16)}</span>
      <span class="summary-text">${esc(st.questions||tr('Skriv en fråga','Add a question'))}</span></button>
    ${notes.map(([idx,n])=>`<section class="card"><b>${t('Skena')} ${Number(idx)+1}</b>
      <span class="soft">${[({bra:t('Sitter bra'),tryck:t('Trycker'),glapp:t('Glappar')})[n.fit],n.sore?t('Ömhet')+' '+Number(n.sore)+'/5':''].filter(Boolean).join(' · ')}</span>
      ${allMarks(n).map(m=>`<span class="summary-text">${esc(describe(m))}</span>`).join('')}
      ${n.text?`<span class="summary-text">${esc(n.text)}</span>`:''}</section>`).join('')}`;
}
register({
  prepare:({id}={}, el)=>visitSheet(visitSummary(id),tr('Inför besöket','Visit summary'),returnDay(el)),
  'plan-options':()=>{
    const panel=openSheet(options());
    panel.querySelector('details.aligners').ontoggle=e=>{showAll=e.target.open;};
  },
  questions:(_, el)=>{
    const panel=visitSheet(`<h2 class="h2">${tr('Frågor till tandläkaren','Questions for the dentist')}</h2>
      <textarea class="input" rows="7" aria-label="${tr('Frågor','Questions')}">${esc(ctx.state.questions)}</textarea>
      <button class="btn" data-act="close-sheet">${t('Stäng')}</button>`, tr('Frågor','Questions'), returnDay(el));
    panel.querySelector('textarea').onchange=()=>ctx.render();
    panel.querySelector('textarea').oninput=e=>set(st=>({...st,questions:e.target.value}),{silent:true});
  }
});

function options() {
  const st = ctx.state;
  const s = ctx.sched;
  if (!s) return '';
  const today = todayStr();
  const appts = [...st.appointments].sort((a, b) => (a.date + (a.time || '') < b.date + (b.time || '') ? -1 : 1));

  let lastPhase = null;
  const row = (it) => {
    const head = it.phaseId !== lastPhase && st.phases.length > 1
      ? `<div class="label" style="padding:16px 0 4px">${esc(phaseLabel(it.phaseName))}</div>` : '';
    lastPhase = it.phaseId;
    let when = '';
    if (it.status === 'done') when = it.start && it.end ? `${fmtShort(it.start)} – ${fmtShort(it.end)}` : t('Klar');
    if (it.status === 'current') when = `${fmtShort(it.start)} – ${fmtShort(it.end)}`;
    if (it.status === 'upcoming') when = fmtShort(it.plannedStart);
    const extra = st.extra[it.idx] ? ` <span class="chip grey">${st.extra[it.idx] > 0 ? '+' : ''}${st.extra[it.idx]} ${t('d')}</span>` : '';
    // Besök som infaller medan skenan används visas på samma rad.
    const visits = it.start ? appts.filter((a) => a.date >= it.start && (!it.end || a.date < it.end)) : [];
    const visit = visits.map((a) => `<div class="small" style="color:var(--accent)">${icon('calendar', 13)} ${esc(a.title || t('Tandläkarbesök'))} ${esc(fmtShort(a.date))}</div>`).join('');
    const right = it.status === 'current'
      ? `<span class="chip">${t`Dag ${Math.min(s.dayOf, s.curLength)} av ${s.curLength}`}</span>`
      : it.status === 'upcoming' && it.idx === s.curIdx + 1
        ? `<span class="chip grey">${relDays(diffDays(today, it.plannedStart))}</span>`
        : '';
    return `${head}<div class="aligner ${it.status}" ${it.status === 'current' ? 'id="current-aligner"' : ''}>
      <span class="n">${it.idx + 1}</span>
      <div style="flex:1;min-width:0"><div class="title" style="font-size:14px">${t`Skena ${it.idx + 1}`}${extra}</div><div class="small muted num">${when}</div>${visit}</div>
      ${right}</div>`;
  };
  // Klara skenor fälls ihop, så att nuvarande och kommande syns direkt.
  const done = s.list.filter((it) => it.status === 'done');
  const rest = s.list.filter((it) => it.status !== 'done');
  const rows = (done.length
    ? `<details><summary class="small muted" style="cursor:pointer;padding:10px 0">${t`Visa ${tn(done.length, 'klar skena', 'klara skenor')}`}</summary>${done.map(row).join('')}</details>`
    : '') + rest.map(row).join('');
  return `<div class="between"><h2 class="h2">${t('Behandlingsplan')}</h2><button class="iconbtn" data-act="close-sheet" aria-label="${t('Stäng')}">${icon('close')}</button></div>

    <section class="card">
      <div class="between" style="align-items:flex-start">
        <div><div class="label">${t('Nu')}</div><div class="big num">${t`Skena ${s.curIdx + 1}`}<span class="muted" style="font-weight:300"> / ${s.total}</span></div></div>
        <div style="text-align:right"><div class="label">${s.next ? t('Nästa byte') : t('Sista skenan klar')}</div>
          <div class="title">${esc(s.next ? fmtDay(s.next.plannedStart) : fmtDay(s.current.plannedEnd))}</div></div></div>
      <div class="bar"><div style="width:${(s.progress * 100).toFixed(1)}%"></div></div>
      <div class="milestones">
        <div><span>${t`Start för skena ${s.total}`}</span><b>${esc(fmtFull(s.list[s.total-1].plannedStart || s.list[s.total-1].start))}</b></div>
        <div><span>${t('Sista skenan klar')}</span><b>${esc(fmtFull(s.finishDate))}</b></div>
      </div>
      ${s.next && !s.paused && !st.retainer ? `<button class="btn block ${s.changeDue ? "" : "ghost"}" data-act="change-now">${t`Byt till skena ${s.curIdx + 2} nu`}</button>` : ''}
      <div class="list">
        ${[['keep', 'timer', 'Behåll längre', 'Flytta nästa byte och alla efter'],
          ['lost', 'alert', 'Tappad eller trasig', 'Gå tillbaka eller vidare en skena'],
          ['jump', 'swap', 'Byt till en annan skena', 'Om tandläkaren har sagt en annan skena'],
          s.paused ? ['resume', 'play', 'Fortsätt behandlingen', 'Pausen läggs till på schemat'] : ['pause', 'pause', 'Pausa behandlingen', 'Vid sjukdom eller när du väntar på nya skenor']]
          .map(([act, ic, title, sub]) => `<button class="item" data-act="${act}"><span class="badge">${icon(ic, 18)}</span><span style="flex:1;min-width:0"><span class="title" style="display:block;font-size:14px">${t(title)}</span><span class="small muted">${t(sub)}</span></span>${icon('chevron', 18)}</button>`).join('')}
      </div>
    </section>

    <button class="btn ghost block" data-act="go" data-tab="schema">${icon('calendar', 18)} ${tr('Öppna Kalender för tandläkarbesök', 'Open Calendar for dental visits')}</button>

    <section class="card" style="gap:0">
      <details class="aligners" ${showAll ? 'open' : ''}><summary class="between" style="cursor:pointer;list-style:none"><span class="title">${t('Alla skenor')}</span><span class="small muted">${t`${s.total} st`} ${icon('chevron', 16)}</span></summary>
      <div style="padding-top:4px">${rows}</div></details>
    </section>

    <section class="card">
      <span class="title">${t('Omgångar')}</span>
      <div class="list">
        ${st.phases.map((p, i) => `<button class="item" data-act="phase-edit" data-i="${i}"><span class="badge">${icon('tooth', 18)}</span>
          <span style="flex:1"><span class="title" style="display:block;font-size:14px">${esc(phaseLabel(p.name))}</span><span class="small muted">${t`${tn(p.count, 'skena', 'skenor')}, ${tn(p.interval, 'dag', 'dagar')} per skena`}</span></span>${icon('chevron', 18)}</button>`).join('')}
      </div>
      <p class="small muted">${t('Har tandläkaren gett dig en extra omgång skenor (refinement), lägg till den här så fortsätter schemat. När du är klar med skenorna kan du starta retainerfasen.')}</p>
      <button class="btn ghost block" data-act="phase-new">${icon('plus', 18)} ${t('Lägg till extra omgång')}</button>
      ${!st.retainer ? `<button class="btn ghost block" data-act="start-retainer">${icon('moon', 18)} ${s.finished ? t('Starta retainerfasen') : tr('Starta retainerfasen i förtid', 'Start the retainer phase early')}</button>` : ''}
    </section>`;
}

// Månadsvyn. view är den månad som visas; den börjar på innevarande månad.
let view = null;
let showAll = false;

function showMonth(next,axis="X"){
  const direction=Math.sign(12*(next.y-view.y)+next.m-view.m);
  const old=document.querySelector('#cal .month-body');
  view=next;
  ctx.render();
  if(!old||!direction||!allowsMotion())return;
  const grid=document.querySelector('#cal .month-body');
  old.inert=true;
  old.setAttribute('aria-hidden','true');
  old.classList.add('month-exit');
  grid.after(old);
  const timing={duration:330,easing:'cubic-bezier(.22,.75,.22,1)'};
  const move=x=>'translate'+axis+'('+x*direction+'%)';
  const exit=old.animate([{opacity:1,transform:'none'},{opacity:0,transform:move(-45)}],timing);
  exit.onfinish=exit.oncancel=()=>old.remove();
  grid.animate([{opacity:0,transform:move(55)},{opacity:1,transform:'none'}],timing);
  document.querySelector('.month-nav h1').animate([{opacity:.3,transform:move(8)},{opacity:1,transform:'none'}],timing);
}

// Behåll spärren mot tröghetsscroll när månaden ritas om.
let lastWheel=-Infinity, wheelSum=0, wheelMoved=false;
function moveMonth(d,axis){
  const n=new Date(view.y,view.m+Number(d),1);
  showMonth({y:n.getFullYear(),m:n.getMonth()},axis);
}

export function mounted() {
  const cal=document.getElementById('cal');
  if (!cal) return;
  const move=(delta,axis)=>{
    const d=delta<0?1:-1;
    if (cal.querySelector('[data-act="cal-move"][data-d="'+d+'"]:not([disabled])')) moveMonth(d,axis);
  };
  let start;
  cal.addEventListener('touchstart', e=>{
    start=e.touches.length===1 ? e.touches[0] : null;
  }, {passive:true});
  cal.addEventListener('touchcancel', ()=>{ start=null; });
  cal.addEventListener('touchend', e=>{
    const from=start;
    start=null;
    if (!from || dragging || e.touches.length) return;
    const dx=e.changedTouches[0].clientX-from.clientX, dy=e.changedTouches[0].clientY-from.clientY;
    const vertical=Math.abs(dy)>Math.abs(dx);
    const delta=vertical?dy:dx;
    if (Math.abs(delta)<45 || Math.abs(delta)<1.4*Math.abs(vertical?dx:dy)) return;
    if (e.cancelable) e.preventDefault();
    move(delta,vertical?'Y':'X');
  }, {passive:false});
  cal.addEventListener('wheel', e=>{
    if (e.ctrlKey || dragging || Math.abs(e.deltaY)<=Math.abs(e.deltaX)) return;
    e.preventDefault();
    if (e.timeStamp-lastWheel>200) { wheelSum=0; wheelMoved=false; }
    lastWheel=e.timeStamp;
    wheelSum+=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?400:1);
    if (!wheelMoved && Math.abs(wheelSum)>=40) {
      wheelMoved=true;
      move(-wheelSum,'Y');
    }
  }, {passive:false});
  setupDrag(cal,()=>{start=null;});
}

// Håll fingret på nästa bytesdag en halv sekund, dra till en ny dag och släpp: bytet flyttas dit,
// och alla senare byten flyttas lika mycket.
let dragging = false;
function setupDrag(cal,cancelSwipe) {
  const src = cal?.querySelector('.cal-day.movable');
  if (!src) return;
  let timer = null, target = null, x, y;
  const dayAt = (x, y) => document.elementFromPoint(x, y)?.closest('.cal-day');
  const clear = () => cal.querySelectorAll('.drop').forEach((el) => el.classList.remove('drop'));
  src.addEventListener('pointerdown', (e) => {
    x=e.clientX; y=e.clientY;
    timer = setTimeout(() => {
      cancelSwipe();
      dragging = true; target = null;
      src.classList.add('lifted'); cal.classList.add('dragging');
      haptic('MEDIUM');
      try { src.setPointerCapture(e.pointerId); } catch { /* äldre webbvy */ }
    }, 450);
  });
  src.addEventListener('pointermove', (e) => {
    if (!dragging) {
      if (Math.hypot(e.clientX-x,e.clientY-y)>10) clearTimeout(timer);
      return;
    }
    e.preventDefault();
    const el = dayAt(e.clientX, e.clientY);
    const d = el?.dataset.d;
    clear();
    if (d && d > todayStr()) { el.classList.add('drop'); if (target !== d) haptic(); target = d; } else target = null;
  });
  const end = () => {
    clearTimeout(timer);
    if (!dragging) return;
    dragging = false;
    src.classList.remove('lifted'); cal.classList.remove('dragging'); clear();
    const s = ctx.sched;
    if (target && target !== s.next.plannedStart) {
      set((st) => keepUntil(st, ctx.sched, target));
      toast(t`Nästa byte flyttat till ${fmtDay(target)}`);
    }
    // Klicket som följer på släppet ska inte öppna dagen.
    src.addEventListener('click', (ev) => ev.stopPropagation(), { capture: true, once: true });
  };
  src.addEventListener('pointerup', end);
  src.addEventListener('pointercancel', end);
}

function calendarCard(st, s) {
  const today = todayStr();
  if (!view) view = monthOf(today);
  const { y, m } = view;
  const weekStart = getLang() === 'en' ? 0 : 1;
  const names = weekdayNames();
  const heads = [...names.slice(weekStart), ...names.slice(0, weekStart)];
  const range = calRange(st, s);
  const key = (yy, mm) => yy * 12 + mm;
  const canPrev = key(y, m) > key(range.from.y, range.from.m);
  const canNext = key(y, m) < key(range.to.y, range.to.m);
  const cells = monthGrid(y, m, weekStart).map((d) => {
    if (!d) return '<span></span>';
    const ds = dayStatus(st, d);
    const ev = dayEvents(st, s, d);
    const cls = ['cal-day', ds.status, ds.level || '', d === today ? 'is-today' : '', d < today && ds.status === 'none' ? 'past' : '',
      s.next && d === s.next.plannedStart && !s.paused && !st.retainer ? 'movable' : ''].join(' ');
    const change = ev.change !== null;
    const event = change ? (ev.plannedChange && d < today ? tr(`Försenat byte till skena ${ev.change + 1}`, `Switch to aligner ${ev.change + 1} overdue`) : t`Byte till skena ${ev.change + 1}`) : ev.finish ? t('Sista skenan klar') : '';
    const visit = ev.appts.length ? t('Tandläkarbesök') : '';
    const label = [fmtLong(d), event, visit, statusLabel(ds)].filter(Boolean).join(', ');
    const symbol = change ? icon('tooth', 15, 2) : ev.finish ? icon('check',16) : '';
    const weekend = [0,6].includes(parseDate(d).getDay());
    return `<div class="cal-cell"><button class="${cls} ${change?'swap-date':''} ${weekend?'weekend':''}" data-act="cal-day" data-d="${d}" aria-label="${esc(label)}" ${d===today?'aria-current="date"':''}>
      <span class="cal-digit">${parseDate(d).getDate()}</span>
      <span class="cal-mark" aria-hidden="true">${symbol}${change ? `<b class="tray-number">${ev.change + 1}</b>` : ''}${visit?`<span class="visit-icon">${icon('dentist',16)}</span>`:''}</span>
    </button></div>`;
  }).join('');
  return `<section id="cal">
    <div class="month-nav">
      <button class="iconbtn" data-act="cal-move" data-d="-1" aria-label="${t('Föregående månad')}" ${canPrev ? '' : 'disabled'}><span style="display:inline-flex;transform:rotate(180deg)">${icon('chevron', 21)}</span></button>
      <h1><button class="plain" data-act="year" data-y="${y}">${esc(monthName(m))} <span>${y}</span></button></h1>
      <button class="iconbtn" data-act="cal-move" data-d="1" aria-label="${t('Nästa månad')}" ${canNext ? '' : 'disabled'}>${icon('chevron', 21)}</button>
      <button class="iconbtn" data-act="appt-new" aria-label="${t('Lägg till tandläkarbesök')}">${icon('plus',20)}</button>
    </div>
    <div class="cal cal-head" aria-hidden="true">${heads.map((h) => `<span>${esc(h.slice(0, getLang() === 'en' ? 1 : 2))}</span>`).join('')}</div>
    <div class="month-stage"><div class="cal month-body">${cells}</div></div>
  </section>`;
}

const statusLabel = (ds) => (ds.status === 'missed' ? (ds.level === 'near' ? t('Nära målet') : t('Långt under målet')) : { met: t('Målet nått'), today: t('Pågår') }[ds.status] || '');

// Från första skenans månad till månaden då sista skenan är klar.
function calRange(st, s) {
  const first = s.list.find((it) => it.start)?.start || todayStr();
  const start = st.wearSince ? todayStr(new Date(Math.min(st.wearSince, parseDate(first).getTime()))) : first;
  const end = s.finishDate > todayStr() ? s.finishDate : todayStr();
  return { from: monthOf(start), to: monthOf(end) };
}

function chewRow(st, d, s) {
  const count = st.chewies?.[d] || 0;
  const active = d === todayStr() && !st.retainer && s.dayOf <= st.settings.chewieDays;
  if (!active && !count) return '';
  return `<div class="between chew-log">
    <span>${icon('chew',18)} ${t('Tuggkuddar')} <b class="num" aria-live="polite" data-count>${count}</b></span>
    ${active ? `<button class="pill" data-act="chewie" data-day="${d}">${icon('plus',15)} ${tr('Registrera','Log')}</button>` : ''}
  </div>`;
}

function chewie({day}, button) {
  if (day !== todayStr() || ctx.state.retainer) return;
  const count = (ctx.state.chewies?.[day] || 0) + 1;
  set(st => ({ ...st, chewies: { ...st.chewies, [day]:count } }), { silent:true });
  button.closest('.chew-log').querySelector('[data-count]').textContent = count;
  haptic();
}

function daySheet(d) {
  const st = ctx.state;
  const s = ctx.sched;
  const today = todayStr();
  const ds = dayStatus(st, d);
  const ev = dayEvents(st, s, d);
  const it = ev.aligner;
  const goal = st.settings.wearGoal * 3600000;
  const dayStart = parseDate(d).getTime();
  const dayEnd = parseDate(addDays(d, 1)).getTime();
  const outs = st.out.map((o, i) => ({ ...o, i })).filter((o) => o.s < dayEnd && (o.e ?? Date.now()) > dayStart);

  let wearHtml = '';
  if (ds.retainer) {
    wearHtml = `<div class="card tight"><span class="title" style="font-size:14px">${ds.status === 'met' ? t('Retainern var i under natten') : t('Ingen retainer markerad')}</span></div>`;
  } else if (ds.worn != null) {
    const pct = Math.min(1, ds.worn / goal);
    wearHtml = `<div class="card tight">
      <div class="between"><span class="label">${t('Bärtid')}</span><span class="small muted">${t`Mål ${st.settings.wearGoal} t`}</span></div>
      <div class="big num">${fmtDuration(ds.worn)}</div>
      <div class="bar"><div style="width:${(pct * 100).toFixed(1)}%;${ds.status === 'missed' ? 'background:var(--warn)' : ''}"></div></div>
      ${outs.length ? `<div class="list">${outs.map((o) => `<button class="item" data-act="out-edit" data-i="${o.i}"><span style="flex:1" class="small">${t('Ute')} ${fmtTime(o.s)}–${o.e ? fmtTime(o.e) : t('nu')}</span><span class="small muted">${fmtDuration((o.e ?? Date.now()) - o.s, { short: true })}</span>${icon('chevron', 16)}</button>`).join('')}</div>` : `<span class="small muted">${t('Skenan var inte ute den här dagen.')}</span>`}
      <button class="btn ghost small" data-act="out-add" data-day="${d}">${icon('plus', 16)} ${t('Lägg till glömd tid ute')}</button>
    </div>`;
  }

  const events = [];
  if (ev.change != null) {
    const n = ev.change + 1;
    const label = !ev.plannedChange ? t`Bytte till skena ${n}` : d < todayStr()
      ? tr(`Försenat byte till skena ${n}`, `Switch to aligner ${n} overdue`) : t`Byte till skena ${n}`;
    events.push(`<div class="item" style="cursor:default"><span class="badge">${icon('tooth', 18)}</span><span class="title">${label}</span></div>`);
  }
  if (ev.finish) events.push(`<div class="item" style="cursor:default"><span class="badge">${icon('check', 18)}</span><span style="flex:1" class="title">${t('Sista skenan klar')}</span></div>`);
  events.push(...ev.appts.flatMap(a=>[apptRow(a),clinicDetails(a),`<button class="btn ghost small" data-act="prepare" data-id="${esc(a.id)}">${tr('Inför besöket','Visit summary')}</button>`]));
  const chew = chewRow(st, d, s);
  if (chew) events.push(chew);

  const panel = openSheet(`
    <h2 class="h2">${esc(fmtLong(d))}</h2>
    ${it ? `<span class="small muted">${t`Skena ${it.idx + 1}`}${it.end ? ` · ${t`dag ${diffDays(it.start, d) + 1} av ${diffDays(it.start, it.end)}`}` : ''}</span>` : ''}
    ${wearHtml}
    ${events.length ? `<div class="list">${events.join('')}</div>` : ''}
    <button class="btn ghost block" data-act="appt-new" data-date="${d}">${icon('plus', 18)} ${t('Lägg till tandläkarbesök')}</button>`, { label: fmtLong(d) });
  panel.dataset.returnDay = d;
}

const apptRow = (a) => `<button class="item" data-act="appt-edit" data-id="${esc(a.id)}">
  <span class="badge">${icon('dentist', 18)}</span>
  <span style="flex:1;min-width:0"><span class="title" style="display:block;font-size:14px">${esc(a.title || t('Tandläkarbesök'))}</span>
  <span class="small muted">${esc(fmtDay(a.date))}${a.time ? ' ' + t('kl') + ' ' + esc(a.time) : ''}${a.note ? ' · ' + esc(a.note) : ''}</span></span>
  ${icon('chevron', 18)}</button>`;

function visitSheet(html, label, day) {
  const panel = openSheet(html, { label, onClose: day ? () => daySheet(day) : undefined });
  if (day) panel.dataset.returnDay = day;
  return panel;
}

const returnDay = el => el?.closest('.sheet')?.dataset.returnDay;
const directions = address => 'https://maps.apple.com/?daddr=' + encodeURIComponent(address);

function clinicDetails(a) {
  if (!a.dentist && !a.clinic && !a.phone && !a.address) return '';
  return `<div class="clinic-details">
    ${a.dentist ? `<span>${esc(a.dentist)}</span>` : ''}
    ${a.clinic ? `<b>${esc(a.clinic)}</b>` : ''}
    ${a.phone ? `<span>${esc(a.phone)}</span>` : ''}
    ${a.address ? `<a href="${directions(a.address)}" target="_blank" rel="noopener">${esc(a.address)}</a>` : ''}
  </div>`;
}

function clinicSearch(panel) {
  const clinic = panel.querySelector('#a-clinic');
  const results = panel.querySelector('#clinic-results');
  const status = panel.querySelector('#clinic-status');
  const manual = tr('Fyll i uppgifterna manuellt.', 'Enter the details manually.');
  const search = plugin('ClinicSearch');
  let version = 0;
  let debounce;
  function clearResults() {
    clearTimeout(debounce);
    results.replaceChildren();
    status.textContent = '';
    return ++version;
  }

  async function lookup(query, request) {
    if (!panel.isConnected) return;
    const current = () => panel.isConnected && request === version;
    status.textContent = t('Söker efter kliniker…');
    try {
      const { items } = await search.suggest({ query });
      if (!current()) return;
      if (!items.length) {
        status.textContent = t('Inga företag hittades. Prova att lägga till en ort.') + ' ' + manual;
        return;
      }
      status.textContent = t('Välj en klinik eller ett företag.');
      for (const item of items) {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'item';
        row.innerHTML = `<span>${esc(item.clinic)}${item.address ? `<br><span class="small soft">${esc(item.address)}</span>` : ''}</span>`;
        row.onclick = () => {
          for (const field of ['clinic','phone','address']) panel.querySelector('#a-' + field).value = item[field] || '';
          panel.querySelector('#a-address').dispatchEvent(new Event('input'));
          clearResults();
          clinic.focus({ preventScroll: true });
        };
        results.append(row);
      }
    } catch {
      if (!current()) return;
      status.textContent = t('Kunde inte hämta företagsförslag.') + ' ' + manual;
    }
  }

  clinic.addEventListener('input', event => {
    const request = clearResults();
    const query = clinic.value.trim();
    if (typeof search?.suggest !== 'function' || event.isComposing || query.length < 3) return;
    debounce = setTimeout(() => lookup(query, request), 350);
  });
  panel.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !status.textContent) return;
    event.stopPropagation();
    clearResults();
    clinic.focus({ preventScroll: true });
  });
}

async function exportVisit(a) {
  const calendar = plugin('CalendarSync');
  if (!calendar) return toast(tr('Kalendern kräver iPhone-appen.', 'Calendar requires the iPhone app.'));
  try {
    if (ctx.state.settings.calendar) {
      if (a.date < todayStr()) return toast(tr('Tidigare besök stannar i appen.', 'Past visits stay in the app.'));
      const result = await syncCalendar(ctx.state, { force: true });
      if (!result.ok) throw result;
    } else {
      const { saved } = await calendar.addVisit(appointmentEvent(a));
      if (!saved) return toast(tr('Besöket sparades bara i appen.', 'Visit saved in the app only.'));
    }
    toast(tr('Besöket är sparat i appen och kalendern.', 'Visit saved in the app and calendar.'));
  } catch (error) {
    toast(error.denied || error.code === 'denied'
      ? tr('Sparat i appen. Tillåt kalenderåtkomst i Inställningar.', 'Saved in the app. Allow calendar access in Settings.')
      : tr('Sparat i appen. Kalendern är inte tillgänglig.', 'Saved in the app. Calendar unavailable.'));
  }
}

function apptSheet(a = {}, day) {
  const sheet = visitSheet(`
    <button class="plain" data-act="close-sheet">${t('Avbryt')}</button>
    <h2 class="h2">${a.id ? t('Ändra tandläkarbesök') : t('Nytt tandläkarbesök')}</h2>
    <div class="field"><label for="a-title">${t('Vad')}</label><input class="input" id="a-title" value="${esc(a.title || t('Kontroll hos tandläkaren'))}"></div>
    <div class="grid2">
      <div class="field"><label for="a-date">${t('Datum')}</label><input class="input" type="date" id="a-date" value="${a.date || todayStr()}"></div>
      <div class="field"><label for="a-time">${t('Tid')}</label><input class="input" type="time" id="a-time" value="${a.time ?? (a.id ? '' : '09:00')}"></div>
    </div>
    ${a.time && a.zone && a.zone !== Intl.DateTimeFormat().resolvedOptions().timeZone ? `<p class="small soft">${tr('Besökets tidszon','Visit time zone')} · ${esc(a.zone)}</p>` : ''}
    <button class="plain" data-act="appt-clear-time">${tr('Ingen tid angiven','No time specified')}</button>
    <div class="field"><label for="a-dentist">${t('Tandläkarens namn')}</label><input class="input" id="a-dentist" value="${esc(a.dentist)}"></div>
    <div class="field"><label for="a-clinic">${tr('Klinik eller företag','Clinic or company')}</label>
      <input class="input" id="a-clinic" autocomplete="off" spellcheck="false" aria-controls="clinic-results" value="${esc(a.clinic)}">
      <div id="clinic-status" class="small soft" role="status"></div>
      <div id="clinic-results" class="list small soft"></div></div>
    <div class="field"><label for="a-phone">${tr('Telefonnummer','Phone number')}</label><input class="input" id="a-phone" type="tel" value="${esc(a.phone)}"></div>
    <div class="field"><label for="a-address">${tr('Gatuadress och ort','Street address and city')}</label><input class="input" id="a-address" value="${esc(a.address)}">
      <a id="visit-directions" target="_blank" rel="noopener">${tr('Vägbeskrivning i Apple Kartor','Directions in Apple Maps')}</a></div>
    <div class="field"><label for="a-note">${t('Anteckning')}</label><textarea class="input" id="a-note" rows="1" enterkeyhint="enter" placeholder="${t('T.ex. hämta nya skenor')}">
${esc(a.note || '')}</textarea></div>
    <button class="btn block" data-act="appt-save" data-id="${esc(a.id)}">${t('Spara')}</button>
    <button class="btn ghost block" data-act="appt-save" data-calendar-copy="true" data-id="${esc(a.id)}">${icon('calendar',18)} ${ctx.state.settings.calendar ? tr('Spara och synka kalendern','Save and sync calendar') : tr('Spara och skapa kalenderkopia','Save and create calendar copy')}</button>
    ${!ctx.state.settings.calendar ? `<p class="small soft">${tr('En kalenderkopia redigeras i iPhone-kalendern.', 'Edit a calendar copy in iPhone Calendar.')}</p>` : ''}
    ${a.id ? `<button class="btn danger block" data-act="appt-delete" data-id="${esc(a.id)}">${t('Ta bort')}</button>` : ''}`, t('Tandläkarbesök'), day);
  clinicSearch(sheet);
  const address = sheet.querySelector('#a-address');
  const link = sheet.querySelector('#visit-directions');
  address.oninput = () => {
    link.hidden = !address.value.trim();
    link.href = directions(address.value.trim());
  };
  address.oninput();
  if (!CSS.supports('field-sizing', 'content')) {
    const note = sheet.querySelector('#a-note');
    const resize = () => {
      note.style.height = 'auto';
      note.style.height = `${note.scrollHeight + note.offsetHeight - note.clientHeight}px`;
    };
    note.addEventListener('input', resize);
    resize();
  }
}

register({
  'phase-edit': ({ i }) => {
    const p = ctx.state.phases[Number(i)];
    openSheet(`
      <h2 class="h2">${esc(phaseLabel(p.name))}</h2>
      <div class="field"><label for="pe-name">${t('Namn')}</label><input class="input" id="pe-name" value="${esc(phaseLabel(p.name))}"></div>
      <div class="grid2">
        <div class="field"><label for="pe-count">${t('Antal skenor')}</label><input class="input num" type="number" id="pe-count" min="1" value="${p.count}"></div>
        <div class="field"><label for="pe-int">${t('Dagar per skena')}</label><input class="input num" type="number" id="pe-int" min="1" value="${p.interval}"></div>
      </div>
      <p class="small muted">${t('Ändrar du dagar per skena räknas alla kommande byten om. Skenor du redan använt påverkas inte.')}</p>
      <button class="btn block" data-act="phase-update" data-i="${i}">${t('Spara')}</button>
      ${ctx.state.phases.length > 1 && Number(i) > 0 ? `<button class="btn danger block" data-act="phase-remove" data-i="${i}">${t('Ta bort omgången')}</button>` : ''}`, { label: phaseLabel(p.name) });
  },
  'phase-update': ({ i }) => {
    const name = document.getElementById('pe-name').value.trim();
    const count = Number(document.getElementById('pe-count').value);
    const interval = Number(document.getElementById('pe-int').value);
    if (!validPhase(ctx.state.phases.filter((_, index) => index !== Number(i)), { count, interval })) return toast(t('Kontrollera siffrorna'));
    if (!canUpdatePhase(ctx.state, Number(i), { count, interval })) return toast(tr('Antalet kan inte ändras eftersom skenor redan har registrerats.', 'The count cannot change because aligners have already been recorded.'));
    set((st) => {
      const p = st.phases[Number(i)];
      return updatePhase(st, Number(i), { ...p, name: name === t('Behandling') ? p.name : name || p.name, count, interval });
    });
    closeSheet();
    toast(t('Sparat'));
  },
  'phase-remove': async ({ i }) => {
    closeSheet();
    if (!canUpdatePhase(ctx.state, Number(i), null)) { toast(t('Du använder redan en skena i den här omgången')); return; }
    if (!(await confirmSheet({ title: t('Ta bort omgången?'), ok: t('Ta bort'), danger: true }))) return;
    set((st) => updatePhase(st, Number(i), null));
  },
  'appt-new': ({ date }, el) => apptSheet(date ? { date } : {}, returnDay(el)),
  'jump-month':({y,m})=>{closeSheet();view={y:Number(y),m:Number(m)};ctx.tab='schema';ctx.render({scrollTop:true});},
  chewie,
  'cal-day': ({ d }) => { if (!dragging) daySheet(d); },
  pause: async () => {
    const ok = await confirmSheet({ title: t('Pausa behandlingen?'), text: t('Inga påminnelser om byten medan pausen pågår. När du fortsätter flyttas schemat lika många dagar.'), ok: t('Pausa') });
    if (!ok) return;
    set((st) => pause(st));
    toast(t('Behandlingen är pausad'));
  },
  'cal-move': ({ d }) => moveMonth(d),
  'cal-today': () => { closeSheet(); showMonth(monthOf(todayStr())); },
  'appt-edit': ({ id }, el) => apptSheet(ctx.state.appointments.find((a) => a.id === id), returnDay(el)),
  'appt-clear-time': () => { document.getElementById('a-time').value = ''; },
  'appt-save': ({ id, calendarCopy }) => {
    const v = (k) => document.getElementById(k).value.trim();
    if (!validDay(v('a-date'))) { toast(t('Välj ett datum')); return; }
    const previous = ctx.state.appointments.find(visit => visit.id === id);
    const sameTime = previous?.time === v('a-time') && previous?.date === v('a-date') && Number.isFinite(previous.timestamp);
    if (v('a-time') && !sameTime && !validLocalTime(v('a-date'), v('a-time'))) {
      toast(tr('Klockslaget finns inte det här datumet. Välj en annan tid.', 'This time does not exist on that date. Choose another time.'));
      return;
    }
    const a = { id: id || uid(), title: v('a-title'), date: v('a-date'), time: v('a-time'), note: v('a-note'),
      dentist: v('a-dentist'), clinic: v('a-clinic'), phone: v('a-phone'), address: v('a-address') };
    if (a.time) {
      a.timestamp = sameTime ? previous.timestamp : +at(a.date, a.time);
      a.zone = sameTime ? previous.zone : Intl.DateTimeFormat().resolvedOptions().timeZone;
      a.eveTimestamp = sameTime ? previous.eveTimestamp : +at(addDays(a.date, -1), '18:00');
    }
    set((st) => ({ ...st, appointments: [...st.appointments.filter((x) => x.id !== a.id), a] }));
    closeSheet();
    if (calendarCopy) return exportVisit(a);
    toast(t('Besöket är sparat'));
  },
  'appt-delete': async ({ id }, el) => {
    const day = returnDay(el);
    if (await confirmSheet({ title: t('Ta bort besöket?'), ok: t('Ta bort'), danger: true })) {
      set((st) => ({ ...st, appointments: st.appointments.filter((x) => x.id !== id) }));
    }
    if (day) daySheet(day);
  },
  lost: () => {
    const s = ctx.sched;
    const cur = s.curIdx + 1;
    openSheet(`
      <h2 class="h2">${t('Tappad eller trasig skena')}</h2>
      <p class="soft">${t('Kontakta din tandläkare. Det vanliga rådet är att gå tillbaka till förra skenan, eller gå vidare till nästa om du nästan var klar med den här.')}</p>
      ${cur > 1 ? `<button class="btn block" data-act="lost-go" data-idx="${s.curIdx - 1}">${t`Gå tillbaka till skena ${cur - 1}`}</button>` : ''}
      ${s.next ? `<button class="btn ghost block" data-act="lost-go" data-idx="${s.curIdx + 1}">${t`Gå vidare till skena ${cur + 1}`}</button>` : ''}
      <p class="small muted">${t('Schemat räknas om från idag.')}</p>`, { label: t('Tappad eller trasig skena') });
  },
  'lost-go': ({ idx }) => {
    const i = Number(idx);
    set(changeTo(ctx.state, i, todayStr(), 'Tappad eller trasig skena'));
    closeSheet();
    haptic('MEDIUM');
    toast(t`Du använder nu skena ${i + 1}`);
  },
  jump: () => {
    const s = ctx.sched;
    openSheet(`
      <h2 class="h2">${tr('Byt till en annan skena', 'Switch to another aligner')}</h2>
      <p class="soft">${t('Om tandläkaren har sagt att du ska byta till en annan skena, eller om du skrev fel när du började.')}</p>
      <div class="grid2">
        <div class="field"><label for="j-n">${t('Skena')}</label><input class="input num" type="number" id="j-n" min="1" max="${s.total}" value="${s.curIdx + 1}"></div>
        <div class="field"><label for="j-d">${t('Började')}</label><input class="input" type="date" id="j-d" value="${todayStr()}" max="${todayStr()}"></div>
      </div>
      <button class="btn block" data-act="jump-save">${t('Spara')}</button>`, { label: tr('Byt till en annan skena', 'Switch to another aligner') });
  },
  'jump-save': () => {
    const n = Number(document.getElementById('j-n').value);
    const d = document.getElementById('j-d').value;
    const total = ctx.sched.total;
    if (!(Number.isInteger(n) && n >= 1 && n <= total)) { toast(t`Välj en skena mellan 1 och ${total}`); return; }
    if (!validDay(d) || d > todayStr()) return toast(t('Välj ett datum'));
    set(changeTo(ctx.state, n - 1, d, 'Ändrad för hand'));
    closeSheet();
    toast(t`Skena ${n} från ${fmtShort(d)}`);
  },
  'phase-new': () => {
    const n = ctx.state.phases.length + 1;
    const iv = ctx.state.phases[ctx.state.phases.length - 1]?.interval || 7;
    openSheet(`
      <h2 class="h2">${t('Extra omgång')}</h2>
      <div class="field"><label for="p-name">${t('Namn')}</label><input class="input" id="p-name" value="${t`Omgång ${n}`}"></div>
      <div class="grid2">
        <div class="field"><label for="p-count">${t('Antal skenor')}</label><input class="input num" type="number" id="p-count" min="1" value="10"></div>
        <div class="field"><label for="p-int">${t('Dagar per skena')}</label><input class="input num" type="number" id="p-int" min="1" value="${iv}"></div>
      </div>
      <p class="small muted">${t('Skenorna läggs efter de du redan har. Numreringen fortsätter i schemat.')}</p>
      <button class="btn block" data-act="phase-save">${t('Lägg till')}</button>`, { label: t('Extra omgång') });
  },
  'phase-save': () => {
    const name = document.getElementById('p-name').value.trim() || t('Extra omgång');
    const count = Number(document.getElementById('p-count').value);
    const interval = Number(document.getElementById('p-int').value);
    if (!validPhase(ctx.state.phases, { count, interval })) { toast(t('Kontrollera siffrorna')); return; }
    set(addPhase(ctx.state, { name, count, interval }));
    closeSheet();
    toast(t`${tn(count, 'skena', 'skenor')} tillagda`);
  },
});
