import { allowsMotion } from './motion.js';
import { reversible } from './changes.js';
import * as photos from './photos.js';
import { ctx, set, register } from './core.js';
import { currentOut, putIn } from './wear.js';
import { todayStr, fmtFull, fmtDuration, fmtDay, fmtTime, monthName, parseDate, addDays } from './dates.js';
import { t, getLang } from './i18n.js';
import { icon, toast, openSheet, closeSheet } from './ui.js';
import { openPauseDial } from './pauseDial.js';
import { forecast, extendBreak, startBreak, report, remaining, milestone } from './routine.js';
import { permission, requestPermission, reschedule } from './notify.js';
import { isNative, haptic, plugin } from './native.js';
import { changeTo } from './schedule.js';


const tr=(sv,en)=>getLang()==='sv'?sv:en;
const button=(act,title,extra='')=>`<button class="btn ghost small" data-act="${act}" ${extra}>${title}</button>`;
const sheet=(title,body)=>openSheet(`<div class="between"><h2 class="h2">${title}</h2><button class="iconbtn" data-act="close-sheet" aria-label="${t('Stäng')}">${icon('close')}</button></div>${body}`,{label:title});

export function projection(st,finish) {
  const {left,over}=forecast(st,finish);
  if(over)return tr('Över dagens paustid med ','Over today’s budget by ')+fmtDuration(Math.max(over,60000));
  return fmtDuration(left)+tr(' kvar idag',' left today');
}
export function chooseDuration() {
  openPauseDial(ctx.state, beginBreak);
}

async function beginBreak(duration) {
  if (currentOut(ctx.state) || ctx.state.retainer) return closeSheet();
  const next=startBreak(ctx.state,duration);
  if (next===ctx.state) return;
  closeSheet();
  reversible(next,()=>tr('Paus till ','Break until ')+fmtTime(next.routine.finish));
  haptic();
  if (!isNative() || next.settings.deferNotifications) return;
  try {
    const allowed = await permission()==='granted' || await requestPermission()==='granted';
    if (ctx.state.routine!==next.routine || !currentOut(ctx.state)) return;
    if (allowed) await reschedule(ctx.state);
    else toast(tr('Pausen är igång. Tillåt notiser i Inställningar för att få en påminnelse.','Break started. Allow notifications in Settings to get a reminder.'));
  } catch {
    toast(tr('Pausen är igång. Kontrollera notiser i Inställningar.', 'Break started. Check notifications in Settings.'));
  }
}

export function budget(st) {
  const {left}=remaining(st);
  return `<button class="pause-link" data-act="timeline">${icon('timer',15)}<span>${tr('Paustid kvar idag','Break time left today')}</span><b class="num">${fmtDuration(left)} ${icon('chevron',14)}</b></button>`;
}

function year(y=new Date().getFullYear()) {
  const s=ctx.sched;
  const years=[...new Set([new Date().getFullYear(),...s.list.filter(i=>i.start).map(i=>parseDate(i.start).getFullYear()),parseDate(s.finishDate).getFullYear()])].sort((a,b)=>a-b);
  const index=years.indexOf(y);
  sheet(tr('Årsöversikt','Year overview'),`<div class="between">${button('year','‹',index>0?`data-y="${years[index-1]}"`:'disabled')}<b>${y}</b>${button('year','›',index+1<years.length?`data-y="${years[index+1]}"`:'disabled')}</div>
    <div class="year-grid">${Array.from({length:12},(_,i)=>{
      const list=s.list.filter(item=>item.start&&item.start.startsWith(y+'-'+String(i+1).padStart(2,'0')));
      return `<button data-act="jump-month" data-y="${y}" data-m="${i}"><strong>${monthName(i)}</strong><small>${list.length?list.map(item=>parseDate(item.start).getDate()).join(' · '):'—'}</small></button>`;
    }).join('')}</div><p class="small muted">${tr('Siffrorna visar startdatum för skenorna. Tryck på en månad.','Numbers show aligner start dates. Tap a month.')}</p>`);
}

export function weekly() {
  const st=ctx.state, s=ctx.sched;
  const [a,b]=report(st);
  const diff=a.avg!=null && b.avg!=null ? a.avg-b.avg : null;
  const facts=[
    [tr('Snitt per hel dag','Daily average'),a.avg==null?'—':fmtDuration(a.avg)],
    [tr('Dagar med målet nått','Days on target'),a.count?a.met+' / '+a.count:'—'],
    [tr('Mot föregående vecka','Change from last week'),diff==null?'—':(diff<0?'−':diff>0?'+':'')+fmtDuration(Math.abs(diff))],
    [tr('Längsta paus','Longest break'),a.count||a.longest?fmtDuration(a.longest):'—'],
    [t('Nästa byte'),!s?.next||s.paused||st.retainer?'—':fmtDay(s.next.start)]
  ];
  sheet(t('Din veckorapport'),`<p class="soft">${fmtDay(a.start)} – ${fmtDay(a.last)}</p>${facts.map(([k,v])=>`<div class="between"><span class="muted small">${k}</span><b>${v}</b></div>`).join('')}
    <p class="small muted">${tr('Uppdateras på söndagar. Bara hela dagar räknas i snittet.','Updated Sundays. Only complete days count towards averages.')}</p>`);
}

export function celebrateProgress() {
  const st=ctx.state,s=ctx.sched;
  if (!s || st.retainer || s.paused || !st.setupDone || document.hidden) return;
  const prev=st.seen?.progress;
  if(prev!=null && prev>=s.progress)return;
  const mark=milestone(prev ?? (s.finished?0:s.progress),s.progress);
  set({...st,seen:{...st.seen,progress:s.progress}},{silent:true});
  if(!mark)return;
  haptic('MEDIUM');
  // A short, non-blocking badge. Leave any undo action and open sheets intact.
  document.querySelector('.milestone-badge')?.remove();
  const badge=document.createElement('div');
  badge.setAttribute('role','status');
  badge.className='milestone-badge'+(mark===100?' finale':'');
  const message=mark===100 ? tr('Sista skenan klar','Final aligner complete') :
    tr('av behandlingen klar','of treatment complete');
  badge.innerHTML=`<svg viewBox="0 0 52 52" aria-hidden="true" fill="none" stroke-width="3">
    <circle cx="26" cy="26" r="22" stroke="var(--track)"/>
    <circle class="award-progress" cx="26" cy="26" r="22" pathLength="100" stroke-dasharray="${mark} 100"
      transform="rotate(-90 26 26)" stroke="var(--accent)" stroke-linecap="round"/>
    <path d="M17 26l6 6 12-13" stroke="var(--accent)" stroke-linejoin="round" stroke-linecap="round"/>
  </svg><div><b>${mark}%</b><span>${message}</span></div>`;
  document.body.append(badge);
  if(allowsMotion()){
    const n=mark===100?32:12;
    for(let i=0;i<n;i++){
      const spark=document.createElement('i');
      badge.append(spark);
      const angle=Math.PI*2*i/n, d=(mark===100?105:65)+13*(i%4);
      spark.animate([{opacity:0},{opacity:1,offset:.2},{opacity:0,
        transform:`translate(${Math.cos(angle)*d}px,${Math.sin(angle)*d}px) scale(.3)`}],
        {duration:mark===100?1650:990,delay:180+(i%5)*90,easing:'ease-out'});
    }
  }
  setTimeout(()=>badge.remove(),mark===100?4400:3200);
}

export function checklist(idx) {
  if(ctx.sched?.next?.idx!==idx)return;
  const fit=[['','—'],['bra',t('Sitter bra')],['tryck',t('Trycker')],['glapp',t('Glappar')]];
  const el=sheet(t`Byt till skena ${idx+1} idag?`,`<p class="small muted">${t('Resten av schemat räknas från idag.')}</p>
    <label class="field">${tr('Tidigare skenans passform','Previous aligner fit')}<select id="old-fit" class="input">${fit.map(([v,k])=>`<option value="${v}">${k}</option>`).join('')}</select></label>
    <label class="switch"><span>${tr('Nya skenan sitter i','New aligner is in')}</span><input type="checkbox" id="worn-new"></label>
    <div class="grid2"><label class="field">${t('Passform')}<select id="new-fit" class="input">${fit.map(([v,k])=>`<option value="${v}">${k}</option>`).join('')}</select></label>
    <label class="field">${tr('Ömhet','Soreness')}<select id="new-sore" class="input"><option value="">—</option>${[1,2,3,4,5].map(i=>`<option>${i}</option>`).join('')}</select></label></div>
    <button class="btn block" data-confirm disabled>${t('Ja, jag har bytt')}</button>
    ${button('keep',t('Behåll längre'))}`);
  const previous=ctx.sched.curIdx;
  const old=el.querySelector('#old-fit');
  old.value=ctx.state.notes[previous]?.fit || '';
  old.onchange=()=>set(st=>({...st,notes:{...st.notes,[previous]:{...st.notes[previous],fit:old.value}}}),{silent:true});
  const confirm=el.querySelector('[data-confirm]');
  el.querySelector('#worn-new').onchange=e=>confirm.disabled=!e.target.checked;
  confirm.onclick=()=>{
    if(ctx.sched?.next?.idx!==idx||confirm.disabled)return;
    const note={...ctx.state.notes[idx]};
    const fit=el.querySelector('#new-fit').value,sore=el.querySelector('#new-sore').value;
    if(fit)note.fit=fit;
    if(sore)note.sore=Number(sore);
    closeSheet();
    const st=changeTo(putIn(ctx.state),idx,todayStr());
    reversible({...st,notes:{...st.notes,[idx]:note}},()=>t('Skena')+' '+(idx+1)+' ✓ · '+(ctx.sched.next?t('Nästa byte')+' '+fmtDay(ctx.sched.next.start):fmtFull(ctx.sched.finishDate)));
    haptic('MEDIUM');
    photos.all().then(list=>{
      if(ctx.sched?.curIdx!==idx || list.some(p=>p.idx===idx && p.angle==='front') || document.querySelector('.sheet,.overlay'))return;
      sheet(tr('Nytt foto för skena ','New photo for aligner ')+(idx+1)+'?',
        `<button class="btn" data-act="capture-new">${icon('camera')} ${t('Ta foto')}</button>${button('close-sheet',tr('Senare','Later'))}`);
    }).catch(()=>toast(tr('Fotobiblioteket är inte tillgängligt','Photo library unavailable')));
  };
}

register({
  year:({y})=>year(y?Number(y):undefined),
  'week-report':weekly,
  'extend-break':()=>{
    const next=extendBreak(ctx.state);
    if(next===ctx.state)return;
    reversible(next,()=>tr('Till ','Until ')+fmtTime(next.routine.finish)+' · '+projection(next,next.routine.finish));
    haptic();
  },
  'app-lock':async()=>{
    const bridge=plugin('WidgetData');
    const {enabled}=await bridge.lockStatus();
    const el=sheet(tr('Applås','App lock'),`<p>${tr('Låser appen när den lämnas. Widget, klocka och notiser förblir synliga.','Locks the app in the background. Widgets, watch and notifications remain visible.')}</p><button class="btn" data-lock>${enabled?tr('Stäng av','Disable'):tr('Aktivera','Enable')}</button>`);
    el.querySelector('[data-lock]').onclick=async()=>{try{await bridge.lockChange({enabled:!enabled});closeSheet();toast(t('Klart'));}catch{toast(tr('Låsinställningen ändrades inte.','Lock unchanged.'));}};
  },
  'choose-icon':async()=>{
    let active;
    try{active=(await plugin('WidgetData').currentIcon()).name;}catch{}
    const choices=[
      ['Original',tr('Original · Standard','Original · Default')],
      ['Mint',tr('Ismint','Ice Mint')],['Ocean',tr('Norrsken','Aurora')],
      ['Sand',tr('Champagne','Champagne')],['Coral',tr('Korall','Coral')]
    ];
    const rows=choices.map(([name,label])=>{
      const selected=active===name;
      const file=name==='Original'?'icon-180':name;
      return `<button class="icon-choice" data-act="pick-icon" data-name="${name}" aria-pressed="${selected}" ${selected?'disabled':''}>
        <img src="icons/${file}.png" width="48" height="48" alt="">${label}
        ${selected?'<span aria-hidden="true">✓</span>':''}</button>`;
    });
    sheet(tr('Appikon','App icon'),rows.join(''));
  },
  'pick-icon':async({name})=>{closeSheet();try{await plugin('WidgetData').chooseIcon({name});}catch{toast(tr('Ikonen kunde inte ändras.','Could not change icon.'));}}
});
