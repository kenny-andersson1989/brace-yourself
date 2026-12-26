import { jaws, zones, jawName, zoneName, entries, allMarks, describe, kinds, kindName, changeMark, toothMarks } from '../trayMarks.js';
import { trayView, mountTray } from '../trayView.js';
import { allowsMotion } from '../motion.js';
import { aligner } from './setup.js';
import { celebrateProgress } from '../studio.js';
import { tr } from '../changes.js';
import { insights } from '../insights.js';
import { streak } from '../calendar.js';
import { diffDays, fmtDay, fmtShort, fmtFull } from '../dates.js';
import * as photos from '../photos.js';
// Min resa, statistik, historik och anteckningar. Flikens interna id är logg för befintliga länkar.

import { ctx, set, register } from '../core.js';
import { esc, icon, openSheet, closeSheet, toast, confirmSheet } from '../ui.js';
import { todayStr, fmtDuration, fmtTime, parseDate, addDays } from '../dates.js';
import * as wear from '../wear.js';
import { t } from '../i18n.js';

const H = 3600000;
const FIT = [
  { id: 'bra', label: 'Sitter bra' },
  { id: 'tryck', label: 'Trycker' },
  { id: 'glapp', label: 'Glappar' },
];
const fitLabel = (id) => t(FIT.find((f) => f.id === id)?.label || '');

let selected=null, jaw='upper', pose={};
function selectTray(idx, animateSelection=false){
  if(!ctx.sched.list[idx])return;
  selected=idx;
  const note=ctx.state.notes[idx];
  if(!entries(note,jaw).length)jaw=allMarks(note)[0]?.jaw||jaw;
  ctx.render();
  if(animateSelection && allowsMotion()){
    const tile=globalThis.document?.querySelector(`.trip-grid [data-i="${idx}"]`);
    tile?.animate?.([{transform:'scale(.94)'},{transform:'scale(1.05)'},{transform:'none'}],{duration:240,easing:'ease-out'});
  }
}
export function leave(){selected=null;jaw='upper';pose={};}
const hasNote = n => !!(n?.text?.trim() || n?.fit || n?.sore || allMarks(n).length);

// Nästa faktiska byte är alltid synligt. Vid bläddring visas vald skenas datum
// på den befintliga underraden, så att rutnätet inte flyttar sig.
function journeyDates(s){
  const row=(label,date)=>`<div class="journey-date-row"><span>${label}</span>${date?`<b>${esc(date)}</b>`:''}</div>`;
  if(ctx.state.retainer)return row(tr('Retainerfas','Retainer phase'),null);
  if(s.paused)return row(tr('Nästa byte pausat','Next switch paused'),null);
  if(s.next)return row(`${t('Nästa byte')} · ${t('Skena')} ${s.next.idx+1}`,fmtDay(s.next.start));
  return row(t('Sista skenan klar'),s.finished?null:fmtDay(s.current.plannedEnd));
}
function journeyContext(s,idx,days){
  if(idx===s.curIdx||idx===s.next?.idx||ctx.state.retainer){
    return s.paused?tr('Pausad','Paused'):s.finished?t('Sista skenan klar'):days===1?tr('1 dag kvar','1 day left'):days+tr(' dagar kvar',' days left');
  }
  const item=s.list[idx];
  if(item.status==='upcoming'&&s.paused)return tr('Planerat byte pausat','Planned switch paused');
  if(!item.start)return tr('Datum för vald skena saknas','No date for selected aligner');
  return (item.status==='done'?tr('Startade','Started'):tr('Planerat byte','Planned switch'))+' · '+fmtFull(item.start);
}
export function render() {
  const s = ctx.sched;
  if (!s) return '';
  const size=globalThis.matchMedia?.('(max-height: 695px)').matches ? 12 : 24;
  if(!s.list[selected])selected=null;
  const idx=selected??s.curIdx;
  const note=ctx.state.notes[idx];
  const start=Math.floor(idx/size)*size;
  const progress=Math.floor(100*s.progress);
  const days=Math.max(0,diffDays(todayStr(),s.finishDate));
  return `<h1 class="sr-only">${tr('Min behandlingsresa','My journey')}</h1>
    <div class="tray-bar">
      <button class="plain" data-act="tray-note">${t('Skena')} ${idx+1} ${icon('pencil',14)}</button>
      <div class="seg">${jaws.map(j=>`<button data-act="tray-jaw" data-jaw="${j}" aria-pressed="${jaw===j}">${jawName(j)}${entries(note,j).length?' •':''}</button>`).join('')}</div>
    </div>
    ${trayView(idx+1,aligner(),s.progress)}
    ${entries(note,jaw).length?`<div class="tray-key">${kinds.filter(k=>entries(note,jaw).some(m=>m.kind===k)).map(k=>`<span data-kind="${k}">${kindName(k)}</span>`).join('')}</div>`:''}
    <section class="journey-summary">
      <div class="journey-percent num">${progress}%</div>
      <span class="small soft journey-context">${esc(journeyContext(s,idx,days))}</span>
      <div class="route"><i style="width:${progress}%"></i></div>
      <div class="journey-dates small" aria-live="polite">${journeyDates(s)}</div>
    </section>
    <section class="journey-steps">
      ${s.total>size?`<div class="between">
        <button class="iconbtn" data-act="trip-date" data-i="${start-1}" ${start===0?'disabled':''} aria-label="${tr('Föregående skenor','Previous aligners')}">‹</button>
        <span class="small soft" aria-live="polite">${tr('Skenor','Aligners')} ${start+1}–${Math.min(start+size,s.total)}</span>
        <button class="iconbtn" data-act="trip-date" data-i="${start+size}" ${start+size>=s.total?'disabled':''} aria-label="${tr('Fler skenor','More aligners')}">›</button>
      </div>`:''}
      <div class="trip-grid">${s.list.slice(start,start+size).map(it=>`<button class="${it.status}" data-act="journal" aria-pressed="${it.idx===idx}" data-i="${it.idx}" ${it.idx===s.curIdx?'aria-current="step"':''} aria-label="${t('Skena')} ${it.idx+1}">${it.idx+1}${hasNote(ctx.state.notes[it.idx])?'<i class="note-dot"></i>':''}</button>`).join('')}</div>
    </section>
    <div class="journey-actions">
      <button class="plain edit-plan" data-act="plan-options">${icon('pencil',16)} ${tr('Ändra behandlingsplan','Edit plan')}</button>
      <button class="plain edit-plan" data-act="questions">${tr('Frågor till tandläkaren','Dentist questions')}${ctx.state.questions?.trim()?' •':''}</button>
    </div>`;
}
export function mounted() {
  const idx=selected??ctx.sched.curIdx;
  mountTray(area=>openMark(idx,area||17),jaw,()=>toothMarks(ctx.state.notes[idx]?.marks?.[jaw]),pose);
  celebrateProgress();
}
function openMark(idx,id,editPose={...pose}){
  if(!zones.includes(id))id=17;
  const note=ctx.state.notes[idx];
  const old=entries(note,jaw).find(m=>m.id===id);
  let kind=old?.kind,level=old?.level||1;
  const title=t('Skena')+' '+(idx+1)+' · '+tr('Markera område','Mark area');
  const panel=openSheet(`<div class="between"><b>${title}</b><button class="iconbtn" data-act="close-sheet" aria-label="${t('Stäng')}">${icon('close')}</button></div>
    <div class="seg">${jaws.map(j=>`<button data-arch="${j}" aria-pressed="${jaw===j}">${jawName(j)}</button>`).join('')}</div>
    ${trayView(idx+1,aligner())}
    <select class="input" aria-label="${tr('Område','Area')}">${zones.map(z=>`<option value="${z}" ${id===z?'selected':''}>${zoneName(z)}${toothMarks(note?.marks?.[jaw])[z]?' •':''}</option>`).join('')}</select>
    <div class="choices tray-kinds">${kinds.map(k=>`<button data-kind="${k}">${kindName(k)}</button>`).join('')}</div>
    <div class="field"><span class="label">${tr('Intensitet','Intensity')}</span>
      <div class="seg">${[1,2,3,4,5].map(n=>`<button data-level="${n}">${n}</button>`).join('')}</div>
      <div class="between small muted"><span>${tr('Låg','Low')}</span><span>${tr('Hög','High')}</span></div>
    </div>
    <button class="btn" data-save>${tr('Spara','Save')}</button>
    <button class="plain" data-act="tray-note">${icon('pencil',14)} ${t('Anteckning')}</button>`,{label:title});
  panel.classList.add("mark-panel");
  const save=panel.querySelector('[data-save]');
  function refresh(){
    save.disabled=!kind&&!old;
    for(const b of panel.querySelectorAll('[data-kind]'))b.setAttribute('aria-pressed',b.dataset.kind===kind);
    for(const b of panel.querySelectorAll('[data-level]'))b.setAttribute('aria-pressed',Number(b.dataset.level)===level);
  }
  for(const b of panel.querySelectorAll('[data-arch]'))b.onclick=()=>{
    if(jaw===b.dataset.arch)return;
    jaw=b.dataset.arch;
    ctx.render();
    openMark(idx,id,editPose);
  };
  panel.querySelector('select').onchange=e=>openMark(idx,Number(e.target.value),editPose);
  for(const b of panel.querySelectorAll('[data-kind]'))b.onclick=()=>{kind=kind===b.dataset.kind?null:b.dataset.kind;refresh();};
  for(const b of panel.querySelectorAll('[data-level]'))b.onclick=()=>{level=Number(b.dataset.level);refresh();};
  function commit(value){
    const marks=changeMark(ctx.state.notes[idx],jaw,id,value,level);
    closeSheet();
    set(st=>({...st,notes:{...st.notes,[idx]:{...st.notes[idx],marks}}}));
  }
  save.onclick=()=>commit(kind);
  mountTray(area=>{if(area)openMark(idx,area,editPose);},jaw,()=>toothMarks(ctx.state.notes[idx]?.marks?.[jaw]),editPose,panel,()=>id);
  refresh();
}
async function openJournal(idx) {
  const item=ctx.sched?.list[idx];
  if(!item)return;
  const panel=openSheet(`<div class="between"><b>${t('Skena')} ${idx+1}</b>
    <span class="small soft">${item.start?fmtFull(item.start):'—'}</span>
    <button class="iconbtn" data-act="close-sheet" aria-label="${t('Stäng')}">${icon('close')}</button></div>
    <div class="note-photos" hidden></div>${journal(idx)}`,{label:t('Anteckning')});
  const list=(await photos.all()).filter(p=>p.idx===idx);
  if(!panel.isConnected||!list.length)return;
  const strip=panel.querySelector('.note-photos');
  strip.hidden=false;
  strip.innerHTML=list.map(p=>`<button class="plain" data-act="photo-open" data-id="${esc(p.id)}"><img alt="${t('Foto')} · ${fmtDay(p.date)}"></button>`).join('');
  strip.querySelectorAll('img').forEach(async(img,i)=>img.src=await photos.url(list[i].id));
}
function journal(idx) {
  const note=ctx.state.notes[idx] || {};
  return `<section class="card journal" data-idx="${idx}">
      <div class="between"><span class="title">${t`Hur känns skena ${idx + 1}?`}</span>${hasNote(note) ? `<span class="chip">${t('Sparad')}</span>` : ''}</div>
      ${allMarks(note).map(m=>`<button class="plain mark-row" data-act="tray-mark" data-jaw="${m.jaw}" data-zone="${m.id}" data-kind="${m.kind}">${esc(describe(m))}</button>`).join('')}
      <button class="plain mark-row" data-act="tray-mark" data-jaw="${jaw}" data-zone="1">+ ${tr('Markera område','Mark area')}</button>
      <div class="field"><span class="label">${t('Ömhet')}</span>
        <div class="seg" role="group" aria-label="${t('Ömhet från 1 till 5')}">${[1, 2, 3, 4, 5].map((n) => `<button aria-pressed="${note.sore === n}" data-act="note-sore" data-v="${n}" style="flex:1;padding:0">${n}</button>`).join('')}</div>
        <div class="between small muted"><span>${t('Ingen')}</span><span>${t('Mycket')}</span></div></div>
      <div class="field"><span class="label">${t('Passform')}</span>
        <div class="seg" role="group" aria-label="${t('Passform')}">${FIT.map((f) => `<button aria-pressed="${note.fit === f.id}" data-act="note-fit" data-v="${f.id}">${t(f.label)}</button>`).join('')}</div></div>
      <div class="field"><div class="between"><label for="note-text">${t('Anteckning')}</label>
        </div>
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
  'trip-date':({i})=>selectTray(Number(i)),
  'tray-jaw':data=>{jaw=data.jaw;ctx.render();},
  'tray-note':()=>openJournal(selected??ctx.sched.curIdx),
  'tray-mark':data=>{
    const idx=Number(document.querySelector('.journal').dataset.idx);
    selected=idx;
    jaw=data.jaw;
    ctx.render();
    openMark(idx,Number(data.zone));
  },
  journal:({i}={})=>{
    const idx=i==null?ctx.sched.curIdx:Number(i);
    if(i!=null && idx!==(selected??ctx.sched.curIdx))selectTray(idx,true);
    else openJournal(idx);
  },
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
      ${allMarks(n).map(m=>`<span class="small soft">${esc(describe(m))}</span>`).join('')}
      <div class="diary" data-diary="${it.idx}"></div>
      ${n.text ? `<div class="small soft">${esc(n.text)}</div>` : ''}</div>`;
  }).filter(Boolean);
  if (!rows.length) return '';
  return `<section class="card" style="gap:0"><div class="between" style="padding-bottom:2px"><span class="title">${t('Per skena')}</span><span class="small muted">${t('Snitt bärtid')}</span></div>
    <div class="list">${rows.join('')}</div></section>`;
}

const updateNote = (patch) => {
  const idx=Number(document.querySelector('.journal')?.dataset.idx);
  if(!ctx.sched?.list[idx])return;
  set((st) => ({ ...st, notes: { ...st.notes, [idx]: { ...(st.notes[idx] || {}), ...patch } } }), {silent:true});
  const tile=document.querySelector('[data-act="journal"][data-i="'+idx+'"]');
  if(tile){
    tile.querySelector('.note-dot')?.remove();
    if(hasNote(ctx.state.notes[idx]))tile.insertAdjacentHTML('beforeend','<i class="note-dot"></i>');
  }
  for (const btn of document.querySelectorAll('.journal [data-v]')) {
    const field=btn.dataset.act.slice(5);
    btn.setAttribute('aria-pressed',String(ctx.state.notes[idx][field])===btn.dataset.v);
  }
};

// Texten sparas medan man skriver, utan att skärmen ritas om.
export function onNoteInput(el) {
  updateNote({text:el.value});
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
    if (e <= s) { e = parseDate(addDays(day, 1)); e.setHours(th,tm,0,0); } // över midnatt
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
