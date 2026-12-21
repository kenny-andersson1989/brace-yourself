import { aligner } from './setup.js';
import { tr } from '../changes.js';
import { insights } from '../insights.js';
import { streak } from '../calendar.js';
import { weekday, fmtDay, fmtShort, fmtFull } from '../dates.js';
import * as photos from '../photos.js';
// Min resa, statistik, historik och anteckningar. Flikens interna id är logg för befintliga länkar.

import { ctx, set, register } from '../core.js';
import { esc, icon, openSheet, closeSheet, toast, confirmSheet } from '../ui.js';
import { todayStr, fmtDuration, fmtTime, parseDate, addDays } from '../dates.js';
import * as wear from '../wear.js';
import { t, getLang } from '../i18n.js';

const H = 3600000;
const FIT = [
  { id: 'bra', label: 'Sitter bra' },
  { id: 'tryck', label: 'Trycker' },
  { id: 'glapp', label: 'Glappar' },
];
const fitLabel = (id) => t(FIT.find((f) => f.id === id)?.label || '');

// Sju avslutade kalenderdagar. Dagens pågående bärtid visas i ringen.
function weekCard(st) {
  const days=wear.lastDays(st,8).slice(0,-1);
  const complete=days.filter(d=>d.worn!=null && !d.partial);
  const avg=complete.length ? complete.reduce((sum,d)=>sum+d.worn,0)/complete.length : null;
  const goal=st.settings.wearGoal*H;
  return `<button class="week-strip" data-act="insights">
    <span class="between"><b>${t('Senaste veckan')}</b><span class="row small">${avg==null?'':t`Snitt ${fmtDuration(avg,{short:true})}`} ${icon('chevron',14)}</span></span>
    <span class="week-dots">${days.map(d=>{
      const tracked=d.worn!=null && !d.partial;
      const label=tracked?fmtDuration(d.worn):'—';
      const status=!tracked?'':d.worn>=goal?'met':'below';
      return `<span class="week-day ${status}" aria-label="${esc(fmtDay(d.date))} · ${label}">
        <span>${esc(weekday(d.date).slice(0,getLang()==='en'?1:2))}</span>
        <i style="--pct:${tracked?Math.min(100,d.worn/goal*100):0}%"></i>
        <span class="num">${tracked?Math.floor(d.worn/H)+':'+String(Math.floor(d.worn/60000)%60).padStart(2,'0'):'—'}</span>
      </span>`;
    }).join('')}</span>
  </button>`;
}

const groupSize = 12;
let selected = null;
export function render() {
  const s = ctx.sched;
  if (!s) return '';
  const item = s.list[selected ?? s.curIdx] || s.current;
  const start = Math.floor(item.idx / groupSize) * groupSize;
  const group = s.list.slice(start, start + groupSize);
  const title = tr('Min behandlingsresa', 'My journey');
  const progress = Math.floor(100*s.progress);
  const date = item.start ? fmtFull(item.start) : '—';
  return `<header class="top-bar"><h1 class="h2">${title}</h1></header>
    <div class="journey-image">${aligner()}</div>
    <section class="journey-summary">
      <div class="between"><b>${t`Skena ${s.curIdx+1} / ${s.total}`}</b><b class="num">${progress}%</b></div>
      <div class="route"><i style="width:${progress}%"></i></div>
      <div class="between small soft"><span>${s.paused?tr('Pausad','Paused'):t('Sista skenan klar')}</span>
        <span>${s.paused?fmtFull(s.paused.since):fmtFull(s.finishDate)}</span></div>
    </section>
    ${weekCard(ctx.state)}
    <section class="journey-steps">
      <div class="between">
        <button class="iconbtn" data-act="trip-date" data-i="${start-1}" ${start===0?'disabled':''} aria-label="${tr('Föregående skenor','Previous aligners')}">‹</button>
        <div class="journey-date" aria-live="polite"><b>${t('Skena')} ${item.idx+1}</b>
          <span class="small soft">${tr('Start','Start date')} · ${esc(date)}</span></div>
        <button class="iconbtn" data-act="trip-date" data-i="${start+groupSize}" ${start+groupSize>=s.total?'disabled':''} aria-label="${tr('Fler skenor','More aligners')}">›</button>
      </div>
      <div class="trip-grid">${group.map(it=>`<button class="${it.status}" data-act="trip-date" data-i="${it.idx}" aria-pressed="${it.idx===item.idx}" aria-label="${t('Skena')} ${it.idx+1}">${it.idx+1}</button>`).join('')}</div>
    </section>
    <div class="grid2"><button class="btn ghost small" data-act="history">${tr('Historik','History')}</button>
      <button class="btn small" data-act="journal">${tr('Anteckna','Note')} · ${s.curIdx+1}</button></div>`;
}

export function mounted() {
  selected = null;
}

function journal() {
  const idx=ctx.sched?.curIdx;
  if(idx==null)return '';
  const note=ctx.state.notes[idx] || {};
  return `<section class="card journal">
      <div class="between"><span class="title">${t`Hur känns skena ${idx + 1}?`}</span>${note.fit || note.text || note.sore ? `<span class="chip">${t('Sparad')}</span>` : ''}</div>
      <div class="field"><span class="label">${t('Ömhet')}</span>
        <div class="seg" role="group" aria-label="${t('Ömhet från 1 till 5')}">${[1, 2, 3, 4, 5].map((n) => `<button aria-pressed="${note.sore === n}" data-act="note-sore" data-v="${n}" style="flex:1;padding:0">${n}</button>`).join('')}</div>
        <div class="between small muted"><span>${t('Ingen')}</span><span>${t('Mycket')}</span></div></div>
      <div class="field"><span class="label">${t('Passform')}</span>
        <div class="seg" role="group" aria-label="${t('Passform')}">${FIT.map((f) => `<button aria-pressed="${note.fit === f.id}" data-act="note-fit" data-v="${f.id}">${t(f.label)}</button>`).join('')}</div></div>
      <div class="field"><label for="note-text">${t('Anteckning')}</label>
        <textarea class="input" id="note-text" data-note placeholder="${t('T.ex. ömt vid framtänderna första dagen')}">${esc(note.text || '')}</textarea></div>

    </section><button class="btn" data-act="close-sheet">${t('Klar')}</button>`;
}

function statistics(period=7) {
  const st=ctx.state;
  const a=insights(st,period);
  const goal=st.settings.wearGoal*H;
  const delta=a.delta;
  const label=tr('Statistik','Statistics');
  openSheet(`<div class="between"><h2 class="h2">${label}</h2>
    <button class="iconbtn" data-act="close-sheet" aria-label="${t('Stäng')}">${icon('close',18)}</button></div>
    <div class="seg">${[[7,tr('7 dagar','7 days')],[30,tr('30 dagar','30 days')],[0,tr('Alla','All')]].map(([n,k])=>`<button data-act="period" data-n="${n}" aria-pressed="${period===n}">${k}</button>`).join('')}</div>
    <section class="card metrics">
      <div class="label">${tr('Snitt för hela dagar','Full-day average')}</div>
      <strong class="big num">${a.avg==null?'—':fmtDuration(a.avg,{short:true})}</strong>
      <div class="small soft">${delta==null?tr('Dagligt mål','Daily goal')+' · '+fmtDuration(goal):(delta<0?'↓ ':'↑ ')+fmtDuration(Math.abs(delta))+' '+tr('mot föregående period','vs previous period')}</div>
      <div class="columns">${a.bars.map(b=>`<button class="plain" data-act="bar" data-start="${b.from}" data-end="${b.to}" data-value="${b.value}" aria-label="${fmtDay(b.from)} · ${fmtDuration(b.value)}">
        <i style="height:${Math.max(1,Math.min(100,b.value/(24*H)*100))}%;background:${b.value>=goal?'var(--green)':'var(--muted)'}"></i>
        <small>${b.from.slice(-2)}</small></button>`).join('')||`<p class="soft">${tr('Diagrammet visas efter första hela dagen.','Chart available after your first full day.')}</p>`}</div>
      <div class="between"><span>${tr('Måldagar','Goal days')} <b>${a.met}/${a.total}</b></span><span>${tr('I rad','Streak')} <b>${streak(st)}</b></span></div>
      ${a.peak==null?'':`<div class="small muted">${tr('Vanligaste pausstart','Most frequent break start')} · ${a.peak}:00–${a.peak}:59</div>`}
    </section>

    <button class="btn ghost" data-act="records">${tr('Rekord','Records')}</button>`,{label});
}

register({
  insights:()=>statistics(),
  period:({n})=>statistics(Number(n)),
  bar:({start,end,value})=>toast(fmtDay(start)+(end===start?'':' – '+fmtDay(end))+' · '+fmtDuration(Number(value))),
  records:()=>{
    const a=insights(ctx.state,0);
    const target=[100,500,1000,2000,5000].find(n=>n>a.hours);
    openSheet(`<h2 class="h2">${tr('Milstolpar','Milestones')}</h2>
      <div class="big">${a.hours} h</div><div class="soft">${tr('Total bärtid','Total wear time')}</div>
      ${target?`<div class="route"><i style="width:${100*a.hours/target}%"></i></div><b>${target-a.hours} h → ${target} h</b>`:''}
      <h3>${tr('Bästa sju dagar','Best seven days')}</h3>
      <p>${a.best?fmtShort(a.best.start)+' – '+fmtShort(a.best.end)+' · '+fmtDuration(a.best.sum/7):'—'}</p>
      <button class="btn ghost" data-act="week-report">${t('Din veckorapport')}</button>`);
  },
  'trip-date':({i})=>{
    if(!ctx.sched.list[Number(i)])return;
    selected=Number(i);
    ctx.render();
  },
  journal:()=>openSheet(journal(),{label:t('Anteckning')}),
  history:async()=>{
    const panel=openSheet(historyDetails());
    const list=await photos.all();
    if(!panel.isConnected)return;
    for(const p of list){
      const row=panel.querySelector('[data-diary="'+Number(p.idx)+'"]');
      if(!row)continue;
      const btn=document.createElement('button');
      btn.className='pill';
      btn.dataset.act='photo-open';
      btn.dataset.id=p.id;
      btn.textContent=t('Foto')+' · '+fmtDay(p.date);
      row.append(btn);
    }
  }
});

function historyDetails() {
  const st = ctx.state;
  const s = ctx.sched;
  if (!s) return '';
  const avg7 = wear.average(st, 7);
  const avg30 = wear.average(st, 30);
  const todayStart = parseDate(todayStr()).getTime();
  const todays = st.out.map((o, i) => ({ ...o, i })).filter((o) => (o.e ?? Date.now()) >= todayStart).reverse();

  return `<section class="card">
      <div class="between"><span class="title">${t('Ute idag')}</span><button class="btn teal small" data-act="out-add">${icon('plus', 16)} ${t('Glömd tid ute')}</button></div>
      ${todays.length ? `<div class="list">${todays.map((o) => `<button class="item" data-act="out-edit" data-i="${o.i}">
        <span class="badge">${icon('timer', 18)}</span>
        <span style="flex:1" class="num">${fmtTime(o.s)} – ${o.e ? fmtTime(o.e) : t('nu')}</span>
        <span class="small muted num">${fmtDuration((o.e ?? Date.now()) - o.s)}</span>${icon('chevron', 18)}</button>`).join('')}</div>` : `<p class="small muted">${t('Skenan har inte varit ute idag.')}</p>`}
    </section>

    <section class="card">
      <span class="title">${t('Bärtid')}</span>
      <div class="grid2">
        <div><div class="label">${t('Snitt 7 dagar')}</div><div class="h2 num">${avg7 != null ? fmtDuration(avg7, { short: true }) : '–'}</div></div>
        <div><div class="label">${t('Snitt 30 dagar')}</div><div class="h2 num">${avg30 != null ? fmtDuration(avg30, { short: true }) : '–'}</div></div>
      </div>
      <button class="item-link" data-act="go" data-tab="schema">${icon('calendar', 16)}<span style="flex:1;text-align:left">${t('Kalender')}</span>${icon('chevron', 16)}</button>
    </section>

    ${perAligner(st, s)}`;
}

// Varje skena med snittbärtid, ömhet och passform, så att det syns om något blivit sämre.
function perAligner(st, s) {
  const today = todayStr();
  const goal = st.settings.wearGoal * H;
  const rows = s.list.filter((it) => it.start && it.status !== 'upcoming').reverse().map((it) => {
    const end = it.status === 'current' ? today : it.end;
    const avg = wear.averageBetween(st, it.start, end);
    // Anteckningen för skenan man har nu står redan överst.
    const n = st.notes[it.idx] || {};
    const fit = n.fit ? fitLabel(n.fit) : '';
    return `<div class="col" style="gap:6px;align-items:stretch;padding:12px 0">
      <div class="between"><span class="title" style="font-size:14px">${t`Skena ${it.idx + 1}`}${it.status === 'current' ? ` <span class="chip">${t('Nu')}</span>` : ''}</span>
        <span class="num small" style="${avg != null && avg < goal ? 'color:var(--warn)' : ''}">${avg != null ? fmtDuration(avg, { short: true }) : '–'}</span></div>
      ${n.sore || fit ? `<div class="row" style="gap:8px">${n.sore ? `<span class="soremeter" aria-label="${t`Ömhet ${n.sore} av 5`}">${[1, 2, 3, 4, 5].map((k) => `<i class="${k <= n.sore ? 'on' : ''}"></i>`).join('')}</span><span class="small muted">${t`Ömhet ${n.sore}/5`}</span>` : ''}${fit ? `<span class="small muted">· ${esc(fit)}</span>` : ''}</div>` : ''}
      <div class="diary" data-diary="${it.idx}"></div>
      ${n.text ? `<div class="small soft">${esc(n.text)}</div>` : ''}</div>`;
  }).filter(Boolean);
  if (!rows.length) return '';
  return `<section class="card" style="gap:0"><div class="between" style="padding-bottom:2px"><span class="title">${t('Per skena')}</span><span class="small muted">${t('Snitt bärtid')}</span></div>
    <div class="list">${rows.join('')}</div></section>`;
}

const updateNote = (patch) => {
  const idx = ctx.sched.curIdx;
  set((st) => ({ ...st, notes: { ...st.notes, [idx]: { ...(st.notes[idx] || {}), ...patch } } }), {silent:true});
  for (const btn of document.querySelectorAll('.journal [data-v]')) {
    const field=btn.dataset.act.slice(5);
    btn.setAttribute('aria-pressed',String(ctx.state.notes[idx][field])===btn.dataset.v);
  }
};

// Texten sparas medan man skriver, utan att skärmen ritas om.
export function onNoteInput(el) {
  const idx = ctx.sched.curIdx;
  set((st) => ({ ...st, notes: { ...st.notes, [idx]: { ...(st.notes[idx] || {}), text: el.value } } }), { silent: true });
}

function outSheet(o, i, day) {
  const today = todayStr();
  openSheet(`
    <h2 class="h2">${o ? t('Ändra tid ute') : t('Lägg till glömd tid ute')}</h2>
    <p class="soft">${t('Glömde du trycka när du tog ut skenan? Lägg till tiden här så blir bärtiden rätt.')}</p>
    <div class="field"><label for="o-day">${t('Dag')}</label><input class="input" type="date" id="o-day" max="${today}" value="${o ? todayStr(new Date(o.s)) : day || today}"></div>
    <div class="grid2">
      <div class="field"><label for="o-from">${t('Från')}</label><input class="input" type="time" id="o-from" value="${o ? fmtTime(o.s) : '12:00'}"></div>
      <div class="field"><label for="o-to">${t('Till')}</label><input class="input" type="time" id="o-to" value="${o?.e ? fmtTime(o.e) : '12:30'}"></div>
    </div>
    <button class="btn block" data-act="out-save" data-i="${i ?? ''}">${t('Spara')}</button>
    ${o ? `<button class="btn danger block" data-act="out-delete" data-i="${i}">${t('Ta bort')}</button>` : ''}`, { label: t('Tid ute') });
}

register({
  'note-sore': ({ v }) => updateNote({ sore: Number(v) }),
  'note-fit': ({ v }) => updateNote({ fit: v }),
  'out-add': ({ day }) => outSheet(null, undefined, day),
  'out-edit': ({ i }) => outSheet(ctx.state.out[Number(i)], Number(i)),
  'out-save': ({ i }) => {
    const day = document.getElementById('o-day').value;
    const from = document.getElementById('o-from').value;
    const to = document.getElementById('o-to').value;
    if (!day || !from || !to) { toast(t('Fyll i dag och tider')); return; }
    const [fh, fm] = from.split(':').map(Number);
    const [th, tm] = to.split(':').map(Number);
    const s = parseDate(day); s.setHours(fh, fm, 0, 0);
    let e = parseDate(day); e.setHours(th, tm, 0, 0);
    if (e <= s) e = new Date(parseDate(addDays(day, 1)).getTime() + (th * 60 + tm) * 60000); // över midnatt
    if (e.getTime() > Date.now()) { toast(t('Sluttiden kan inte vara senare än nu')); return; }
    const entry = { s: s.getTime(), e: e.getTime() };
    if(ctx.state.out.some((o,j)=>(i===''||j!==Number(i)) && entry.s<(o.e??Infinity) && entry.e>o.s)){
      toast(tr('Tiden överlappar en annan paus.','This overlaps another break.'));
      return;
    }
    set((st) => {
      const out = st.out.slice();
      if (i !== '' && i != null) out.splice(Number(i), 1);
      // En pågående tid ute ska ligga sist.
      const open = out.length && out[out.length - 1].e == null ? out.pop() : null;
      out.push(entry);
      out.sort((a, b) => a.s - b.s);
      if (open) out.push(open);
      return { ...st, out, wearSince: Math.min(st.wearSince || entry.s, entry.s) };
    });
    closeSheet();
    toast(t('Sparat'));
  },
  'out-delete': async ({ i }) => {
    closeSheet();
    if (!(await confirmSheet({ title: t('Ta bort tiden?'), ok: t('Ta bort'), danger: true }))) return;
    set((st) => ({ ...st, out: st.out.filter((_, j) => j !== Number(i)) }));
  },
});
