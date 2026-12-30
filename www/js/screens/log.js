import { supplyStatus } from '../supply.js';
import { jaws, zones, jawName, zoneName, entries, allMarks, describe, kinds, kindName, changeMark, toothMarks } from '../trayMarks.js';
import { trayView, mountTray } from '../trayView.js';
import { allowsMotion } from '../motion.js';
import { aligner } from './setup.js';
import { celebrateProgress, editTrayDates } from '../studio.js';
import { tr } from '../changes.js';
import { insights } from '../insights.js';
import { streak } from '../calendar.js';
import { diffDays, fmtDay, fmtShort, fmtFull } from '../dates.js';
import * as photos from '../photos.js';
// Min resa, statistik, historik och anteckningar. Flikens interna id är logg för befintliga länkar.

import { ctx, set, register, actions } from '../core.js';
import { esc, icon, openSheet, closeSheet, toast, confirmSheet } from '../ui.js';
import { todayStr, fmtDuration, fmtTime, parseDate, validLocalTime, at } from '../dates.js';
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

// En datumrad: nästa byte för aktuell skena, startdatum för vald skena.
function journeyDates(s,idx){
  const row=(label,date)=>`<div class="journey-date-row"><span>${label}</span>${date?`<b>${esc(date)}</b>`:''}</div>`;
  if(ctx.state.retainer)return row(tr('Retainerfas','Retainer phase'),null);
  if(s.paused)return row(tr('Nästa byte pausat','Next switch paused'),null);
  if(idx!==s.curIdx){
    const item=s.list[idx];
    if(!item.start)return row(tr('Datum för vald skena saknas','No date for selected aligner'),null);
    return row(item.status==='done'?tr('Faktiskt bytesdatum','Actual switch date'):tr('Planerat bytesdatum','Planned switch date'),
      fmtDay(item.status==='upcoming' ? item.plannedStart : item.start));
  }
  return row(tr('Faktiskt bytesdatum','Actual switch date'),fmtDay(s.current.actualStart)) +
    (s.next ? row(t('Nästa byte'),fmtDay(s.next.plannedStart)) :
      row(t('Sista skenan klar'),s.finished?null:fmtDay(s.current.plannedEnd)));
}
function journeyContext(s,idx,days){
  return s.paused?tr('Pausad','Paused'):s.finished?t('Sista skenan klar'):
    days===1?tr('1 dag kvar av behandlingen','1 day left of treatment'):
    days+tr(' dagar kvar av behandlingen',' days left of treatment');
}
export function render() {
  const s = ctx.sched;
  if (!s) return '';
  const size=globalThis.matchMedia?.('(max-height: 695px)').matches ? 12 : 24;
  if(!s.list[selected])selected=null;
  const idx=selected??s.curIdx;
  const note=ctx.state.notes[idx];
  const supply=supplyStatus(ctx.state,s);
  const start=Math.floor(idx/size)*size;
  const progress=Math.floor(100*s.progress);
  const days=Math.max(0,diffDays(todayStr(),s.finishDate));
  return `<h1 class="sr-only">${tr('Min behandlingsresa','My journey')}</h1>
    <div class="tray-bar">
      <div class="seg">${jaws.map(j=>`<button data-act="tray-jaw" data-jaw="${j}" aria-pressed="${jaw===j}">${jawName(j)}${entries(note,j).length?' •':''}</button>`).join('')}</div>
    </div>
    ${trayView(idx+1,aligner(),s.progress)}
    ${entries(note,jaw).length?`<div class="tray-key">${kinds.filter(k=>entries(note,jaw).some(m=>m.kind===k)).map(k=>`<span data-kind="${k}">${kindName(k)}</span>`).join('')}</div>`:''}
    <section class="journey-summary">
      <div class="journey-percent num">${progress}%</div>
      <span class="small soft journey-context">${esc(journeyContext(s,idx,days))}</span>
      <div class="route"><i style="width:${progress}%"></i></div>
      <div class="journey-dates small" aria-live="polite">${journeyDates(s,idx)}</div>
      <button class="plain journey-edit-date" data-act="edit-tray-dates" data-i="${idx}">${icon('pencil',14)} ${tr('Ändra datum','Edit dates')} · ${t('Skena')} ${idx+1}</button>
    </section>
    <section class="journey-steps">
      ${!ctx.state.retainer?`<div class="supply-row small"><span>${icon('home',16)} ${supply?(supply.first<=supply.last&&!s.finished?tr('Hemma: skena ','At home: aligner ')+supply.first+(supply.first<supply.last?'–'+supply.last:''):tr('Inga kommande skenor hemma','No upcoming aligners at home')):tr('Skenor hemma: ej angivet','Aligners at home: not set')}</span><button class="plain" data-act="supply-edit">${supply?tr('Ändra','Edit'):tr('Ange','Set')}</button></div>
      ${supply&&supply.last<s.total&&supply.left<=ctx.state.settings.reorderAt&&!s.finished?`<p class="small soft supply-hint">${supply.left} ${tr('kommande skenor kvar hemma · Kontakta tandläkaren om fler skenor','upcoming aligners left at home · Contact your dentist for more aligners')}</p>`:''}`:''}
      ${s.total>size?`<div class="between">
        <button class="iconbtn" data-act="trip-date" data-i="${start-1}" ${start===0?'disabled':''} aria-label="${tr('Föregående skenor','Previous aligners')}">‹</button>
        <span class="small soft" aria-live="polite">${tr('Skenor','Aligners')} ${start+1}–${Math.min(start+size,s.total)}</span>
        <button class="iconbtn" data-act="trip-date" data-i="${start+size}" ${start+size>=s.total?'disabled':''} aria-label="${tr('Fler skenor','More aligners')}">›</button>
      </div>`:''}
      <div class="trip-grid">${s.list.slice(start,start+size).map(it=>`<button class="${it.status}" data-act="journal" aria-pressed="${it.idx===idx}" data-i="${it.idx}" ${it.idx===s.curIdx?'aria-current="step"':''} aria-label="${t('Skena')} ${it.idx+1}${!ctx.state.retainer&&supply?.has(it.idx)?tr(' · Hemma',' · At home'):''}">${it.idx+1}${!ctx.state.retainer&&supply?.has(it.idx)?`<span class="supply-icon" aria-hidden="true">${icon('home',11)}</span>`:''}${hasNote(ctx.state.notes[it.idx])?'<i class="note-dot"></i>':''}</button>`).join('')}</div>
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
function editSupply(){
  const sched=ctx.sched, current=supplyStatus(ctx.state,sched);
  const title=tr('Skenor hemma','Aligners at home');
  const panel=openSheet(`<div class="between"><b>${title}</b><button class="iconbtn" data-act="close-sheet" aria-label="${t('Stäng')}">${icon('close')}</button></div>
    <p class="small soft">${tr('Välj den sista skenan du har fått. Vi räknar med att du har alla skenor från den aktuella till den valda. Uppdatera när du får fler.','Choose the last aligner you have received. We count all aligners from your current one through your selection. Update this when you receive more.')}</p>
    <label class="field">${tr('Sista skenan jag har fått','Last aligner I have received')}<select class="input" id="supply-last"><option value="">${tr('Ej angivet','Not set')}</option>${sched.list.map(it=>`<option value="${it.idx+1}" ${current?.last===it.idx+1?'selected':''}>${t('Skena')} ${it.idx+1}</option>`).join('')}</select></label>
    <button class="btn" data-supply-save>${tr('Spara','Save')}</button>`,{label:title});
  panel.querySelector('[data-supply-save]').onclick=()=>{
    const value=panel.querySelector('select').value;
    closeSheet();
    set(st=>({...st,supply:value?{last:Number(value),updatedAt:Date.now()}:null}));
  };
}
function openMark(idx,id,editPose={...pose},editJaw=jaw){
  if(!zones.includes(id))id=17;
  const note=ctx.state.notes[idx];
  let draft=note?.marks||{};
  let kind,level;
  function loadTooth(){
    const mark=toothMarks(draft[editJaw])[id];
    kind=mark?.kind;level=mark?.level||1;
  }
  loadTooth();
  const title=t('Skena')+' '+(idx+1)+' · '+tr('Hur känns skenan?','How does the aligner feel?');
  const panel=openSheet(`<div class="between"><b>${title}</b><button class="iconbtn" data-act="close-sheet" aria-label="${t('Stäng')}">${icon('close')}</button></div>
    <div class="seg">${jaws.map(j=>`<button data-arch="${j}" aria-pressed="${editJaw===j}">${jawName(j)}</button>`).join('')}</div>
    ${trayView(idx+1,aligner())}
    <select class="input" aria-label="${tr('Område','Area')}">${zones.map(z=>`<option value="${z}" ${id===z?'selected':''}>${zoneName(z,editJaw)}${toothMarks(note?.marks?.[editJaw])[z]?' •':''}</option>`).join('')}</select>
    <div class="choices tray-kinds">${kinds.map(k=>`<button data-kind="${k}">${kindName(k)}</button>`).join('')}</div>
    <div class="field"><label for="tray-note-text">${t('Anteckning')}</label>
      <textarea class="input" id="tray-note-text">${esc(note?.text||'')}</textarea>
    </div>
    <div class="note-photos" hidden></div>
    <button class="btn" data-save>${tr('Spara','Save')}</button>`,{label:title});
  panel.classList.add("mark-panel");
  const save=panel.querySelector('[data-save]');
  let view;
  function refresh(){
    for(const b of panel.querySelectorAll('[data-arch]'))b.setAttribute('aria-pressed',b.dataset.arch===editJaw);
    panel.querySelector('select').value=String(id);
    for(const option of panel.querySelectorAll('select option')){
      const tooth=Number(option.value);
      option.textContent=zoneName(tooth,editJaw)+(toothMarks(draft[editJaw])[tooth]?' •':'');
    }
    for(const b of panel.querySelectorAll('[data-kind]'))b.setAttribute('aria-pressed',b.dataset.kind===kind);
    view?.redraw();
  }
  function selectTooth(next){
    if(!zones.includes(next))return;
    id=next;loadTooth();refresh();
  }
  function updateDraft(){
    draft=changeMark({marks:draft},editJaw,id,kind,level);
    refresh();
  }
  for(const b of panel.querySelectorAll('[data-arch]'))b.onclick=()=>{
    if(editJaw===b.dataset.arch)return;
    editJaw=b.dataset.arch;
    view?.setJaw(editJaw);
    loadTooth();refresh();
  };
  panel.querySelector('select').onchange=e=>selectTooth(Number(e.target.value));
  for(const b of panel.querySelectorAll('[data-kind]'))b.onclick=()=>{
    kind=kind===b.dataset.kind?null:b.dataset.kind;updateDraft();
  };
  save.onclick=()=>{
    const text=panel.querySelector('#tray-note-text').value;
    closeSheet();
    set(st=>({...st,notes:{...st.notes,[idx]:{...st.notes[idx],marks:draft,text}}}));

  };
  loadNotePhotos(panel,idx);
  view=mountTray(selectTooth,editJaw,()=>toothMarks(draft[editJaw]),editPose,panel,()=>id);
  refresh();
}

function openJournal(idx) {
  if(!ctx.sched?.list[idx])return;
  openMark(idx,entries(ctx.state.notes[idx],jaw)[0]?.id||17);
}
async function loadNotePhotos(panel,idx){
  const list=(await photos.all()).filter(p=>p.idx===idx);
  if(!panel.isConnected||!list.length)return;
  const strip=panel.querySelector('.note-photos');
  strip.hidden=false;
  strip.innerHTML=list.map(p=>`<button class="plain" data-act="photo-open" data-id="${esc(p.id)}"><img alt="${t('Foto')} · ${fmtDay(p.date)}"></button>`).join('');
  strip.querySelectorAll('img').forEach(async(img,i)=>img.src=await photos.url(list[i].id));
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
  'supply-edit':editSupply,
  'trip-date':({i})=>selectTray(Number(i)),
  'edit-tray-dates':({i})=>editTrayDates(Number(i)),
  'tray-jaw':data=>{jaw=data.jaw;ctx.render();},
  'tray-note':()=>openJournal(selected??ctx.sched.curIdx),
  'tray-mark':data=>{
    const idx=Number(document.querySelector('.journal')?.dataset.idx ?? selected ?? ctx.sched.curIdx);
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

function outSheet(o, i, day, returnDay) {
  const today = todayStr();
  const panel = openSheet(`
    <h2 class="h2">${o ? t('Ändra tid ute') : t('Lägg till glömd tid ute')}</h2>
    <p class="soft">${t('Glömde du trycka när du tog ut skenan? Lägg till tiden här så blir bärtiden rätt.')}</p>
    <div class="field"><label for="o-day">${t('Dag')}</label><input class="input" type="date" id="o-day" max="${today}" value="${o ? todayStr(new Date(o.s)) : day || today}"></div>
    <div class="grid2">
      <div class="field"><label for="o-from">${t('Från')}</label><input class="input" type="time" id="o-from" value="${o ? fmtTime(o.s) : '12:00'}"></div>
      <div class="field"><label for="o-to">${t('Till')}</label><input class="input" type="time" id="o-to" value="${o?.e ? fmtTime(o.e) : '12:30'}"></div>
    </div>
    <div class="field"><label for="o-end-day">${tr('Slutdatum', 'End date')}</label><input class="input" type="date" id="o-end-day" max="${today}" value="${o?.e ? todayStr(new Date(o.e)) : ''}"></div>
    <p class="small soft" role="status" id="out-length"></p>
    <button class="btn block" data-act="out-save" data-i="${i ?? ''}">${t('Spara')}</button>
    ${o ? `<button class="btn danger block" data-act="out-delete" data-i="${i}">${t('Ta bort')}</button>` : ''}`, { label: t('Tid ute'), onClose: returnDay ? () => actions['cal-day']({ d: returnDay }) : undefined });
  if (returnDay) panel.dataset.returnDay = returnDay;
  const preview = () => {
    const entry = outEntry();
    document.getElementById('out-length').textContent = entry
      ? tr('Längd: ', 'Duration: ') + fmtDuration(entry.e - entry.s) : '';
  };
  document.getElementById('o-from').closest('.sheet').addEventListener('input', preview);
  preview();
}

function outEntry() {
  const value = id => document.getElementById(id).value;
  const day = value('o-day');
  const endDay = value('o-end-day') || day;
  const from = value('o-from');
  const to = value('o-to');
  if (!validLocalTime(day, from) || !validLocalTime(endDay, to)) return null;
  const s = +at(day, from);
  const e = +at(endDay, to);
  return e > s ? { s, e } : null;
}

register({
  'note-sore': ({ v }) => updateNote({ sore: Number(v) }),
  'note-fit': ({ v }) => updateNote({ fit: v }),
  'out-add': ({ day }, el) => outSheet(null, undefined, day, el?.closest('.sheet')?.dataset.returnDay),
  'out-edit': ({ i }, el) => outSheet(ctx.state.out[Number(i)], Number(i), undefined, el?.closest('.sheet')?.dataset.returnDay),
  'out-save': ({ i }) => {
    const entry = outEntry();
    if (!entry) return toast(tr('Ange giltiga tider och ett slut efter starten. Välj slutdatum om pausen gick över midnatt.', 'Enter valid times and an end after the start. Choose an end date if the break crossed midnight.'));
    if (entry.e > Date.now()) return toast(t('Sluttiden kan inte vara senare än nu'));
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
  'out-delete': async ({ i }, el) => {
    const returnDay = el.closest('.sheet')?.dataset.returnDay;
    if (!(await confirmSheet({ title: t('Ta bort tiden?'), ok: t('Ta bort'), danger: true }))) {
      outSheet(ctx.state.out[Number(i)], Number(i), undefined, returnDay);
      return;
    }
    set(st => ({ ...st, out: st.out.filter((_, j) => j !== Number(i)) }));
    if (returnDay) actions['cal-day']({ d: returnDay });
  },
});
