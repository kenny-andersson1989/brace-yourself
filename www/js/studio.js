import { reversible } from './changes.js';
import * as photos from './photos.js';
import { ctx, set, register, go } from './core.js';
import { currentOut, putIn } from './wear.js';
import { todayStr, fmtFull, fmtDuration, fmtDay, fmtTime, monthName, parseDate, addDays } from './dates.js';
import { t, getLang } from './i18n.js';
import { icon, toast, openSheet, closeSheet, esc } from './ui.js';
import { presets, minutes, startBreak, activeBreak, report, remaining, milestone } from './routine.js';
import { permission, requestPermission, reschedule } from './notify.js';
import { isNative, haptic, plugin } from './native.js';
import { changeTo } from './schedule.js';
import { openCapture } from './capture.js';
import { aligner } from './screens/setup.js';

const tr=(sv,en)=>getLang()==='sv'?sv:en;
const label=k=>({coffee:tr('Fika','Coffee'),lunch:'Lunch',dinner:tr('Middag','Dinner'),brush:tr('Tandborstning','Brushing')})[k];
const button=(act,title,extra='')=>`<button class="btn ghost small" data-act="${act}" ${extra}>${title}</button>`;
const sheet=(title,body)=>openSheet(`<div class="between"><h2 class="h2">${title}</h2><button class="iconbtn" data-act="close-sheet" aria-label="${t('Stäng')}">${icon('close')}</button></div>${body}`,{label:title});
const row=(act,title,note,glyph)=>`<button class="item" data-act="${act}"><span class="badge">${icon(glyph,18)}</span><span style="flex:1"><b>${title}</b><span class="small muted" style="display:block">${note}</span></span>${icon('chevron',15)}</button>`;

export function pauseTools(st) {
  const b=activeBreak(st);
  const reminder=b ? `<div class="routine-info"><b>${label(b.key)} · ${fmtTime(b.finish)}</b>
    <div>${b.night?t('Kom ihåg att rengöra skenorna när du borstar tänderna.'):b.finish>Date.now()?tr('Påminnelse när pausen är slut','Reminder when the break ends'):t('Pausen är slut')}</div></div>` : '';
  return reminder+`<div class="choices">${Object.keys(presets).map(k=>`<button data-act="routine" data-key="${k}" aria-pressed="${b?.key===k}">${label(k)} <small>${minutes(st.settings,k)} min</small></button>`).join('')}</div>`;
}

export function budget(st) {
  const {left}=remaining(st);
  return `<div class="between small"><span>${tr('Paustid kvar idag','Break time left today')}</span><b class="num" style="color:var(--accent)">${fmtDuration(left)}</b></div>`;
}

export function hero(s,st) {
  const done=Math.floor(s.progress*100);
  return `<button class="trip" data-act="journey"><span class="tray-mini ${currentOut(st)?'out':''}">${aligner()}</span>
    <span>${tr('Min behandlingsresa','My progress')} <b>${done}%</b></span>${icon('chevron',15)}</button>`;
}

function journey() {
  const s=ctx.sched;
  sheet(tr('Min behandlingsresa','My progress'),`<div class="trip-art">${aligner()}</div>
    <div class="between"><b>${t`Skena ${s.curIdx+1} / ${s.total}`}</b><b>${Math.floor(s.progress*100)}%</b></div>
    <div class="route"><i style="width:${s.progress*100}%"></i></div>
    <div class="trip-grid">${s.list.map(it=>`<button class="${it.status}" data-act="trip-date" data-i="${it.idx}" aria-label="${t('Skena')} ${it.idx+1}">${it.idx+1}</button>`).join('')}</div>
    <p id="trip-date" aria-live="polite" class="soft">${tr('Tryck på en skena för att se startdatum.','Tap an aligner for its start date.')}</p>
    ${button('year',tr('Årsöversikt','Year overview'))}`);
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

export function settings(st) {
  const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;
  return `<section class="card"><span class="title">${tr('Rutiner och snabbval','Routines and shortcuts')}</span><div class="list">
    ${row('shortcuts',tr('Snabbval på Idag','Today shortcuts'),tr('Välj två knappar','Choose two buttons'),'grid')}
    ${row('routines',tr('Rutiner','Routines'),t('Tuggkuddar')+' · '+t('Borsta och rengör'),'drop')}
    ${row('timings',tr('Pausknappar','Break presets'),Object.keys(presets).map(k=>minutes(st.settings,k)).join(' · ')+' min','timer')}
    ${row('week-report',t('Din veckorapport'),tr('Varje söndag','Every Sunday'),'log')}
    <label class="switch"><span>${tr('Påminn på söndagar kl 19','Remind me Sundays at 19:00')}</span><input type="checkbox" data-setting="weeklyReport" ${st.settings.weeklyReport?'checked':''}></label>
    ${row('travel',tr('Reseläge','Travel mode'),esc(zone||'—'),'calendar')}
    ${isNative()?row('app-lock',tr('Applås','App lock'),tr('Face ID, Touch ID eller kod','Face ID, Touch ID or passcode'),'shield')+row('choose-icon',tr('Appikon','App icon'),tr('Välj färg','Choose a colour'),'grid'):''}
  </div></section>`;
}

export function checkZone(){
  const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;
  const st=ctx.state;
  if (!st.settings.travelZone || !zone || zone===st.settings.travelZone) return;
  set({...st,settings:{...st.settings,travelZone:zone}},{silent:true});
  toast(tr('Ny tidszon. Påminnelserna följer lokal tid.','New time zone. Reminders use local time.'));
}

export function celebrateProgress() {
  const st=ctx.state,s=ctx.sched;
  if (!s||st.retainer||!st.setupDone) return;
  const prev=st.seen?.progress;
  const mark=milestone(prev??s.progress,s.progress);
  if(prev!=null&&prev>=s.progress)return;
  set({...st,seen:{...st.seen,progress:s.progress}},{silent:true});
  if(mark){
    haptic('MEDIUM');
    toast(tr('Du har nått ','You reached ')+mark+'%!');
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
      document.querySelector('.trip')?.animate([{transform:'scale(1)'},{transform:'scale(1.05)',background:'var(--teal)'},{transform:'scale(1)'}],{duration:850});
  }
}

export function checklist(idx, count=0) {
  if(ctx.sched?.next?.idx!==idx)return;
  const fit=[['','—'],['bra',t('Sitter bra')],['tryck',t('Trycker')],['glapp',t('Glappar')]];
  const el=sheet(t`Byt till skena ${idx+1} idag?`,`<p class="small muted">${t('Resten av schemat räknas från idag.')}</p>
    <label class="field">${tr('Tidigare skenans passform','Previous aligner fit')}<select id="old-fit" class="input">${fit.map(([v,k])=>`<option value="${v}">${k}</option>`).join('')}</select></label>
    <div data-photo-count class="small soft"></div>
    ${button('photo-change',count?'✓ '+count+' '+t('Foton'):t('Foton'))}
    <label class="switch"><span>${tr('Nya skenan sitter i','New aligner is in')}</span><input type="checkbox" id="worn-new"></label>
    <div class="grid2"><label class="field">${t('Passform')}<select id="new-fit" class="input">${fit.map(([v,k])=>`<option value="${v}">${k}</option>`).join('')}</select></label>
    <label class="field">${tr('Ömhet','Soreness')}<select id="new-sore" class="input"><option value="">—</option>${[1,2,3,4,5].map(i=>`<option>${i}</option>`).join('')}</select></label></div>
    <button class="btn block" data-confirm disabled>${t('Ja, jag har bytt')}</button>`);
  const previous=ctx.sched.curIdx;
  const old=el.querySelector('#old-fit');
  old.value=ctx.state.notes[previous]?.fit || '';
  old.onchange=()=>set(st=>({...st,notes:{...st.notes,[previous]:{...st.notes[previous],fit:old.value}}}),{silent:true});
  photos.all().then(list=>{
    const n=new Set(list.filter(p=>p.idx===idx).map(p=>p.angle)).size;
    el.querySelector('[data-photo-count]').textContent=t('Foton')+' · '+n+'/5 '+(n<5?tr('· Komplettera om du vill','· Add missing views if you like'):'✓');
  });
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

  };
}

register({
  journey, year:({y})=>year(y?Number(y):undefined),
  'trip-date':({i})=>{
    const item=ctx.sched.list[Number(i)];
    document.getElementById('trip-date').textContent=t('Skena')+' '+(item.idx+1)+' · '+(item.start?fmtFull(item.start):'—');
  },
  'week-report':weekly,
  routine:async({key})=>{
    closeSheet();
    set(startBreak(ctx.state,key));
    haptic();
    if(isNative()) {
      if((await permission())==='granted' || (await requestPermission())==='granted') await reschedule(ctx.state);
      else toast(tr('Tillåt notiser i Inställningar.','Allow notifications in Settings.'));
    }
  },
  timings:()=>{
    const el=sheet(tr('Pausknappar','Break presets'),`<div class="grid2">${Object.keys(presets).map(k=>`<label class="field">${label(k)} · min<input class="input" type="number" min="1" max="180" data-time="${k}" value="${minutes(ctx.state.settings,k)}"></label>`).join('')}</div><button class="btn block" data-save>${t('Spara')}</button>`);
    el.querySelector('[data-save]').onclick=()=>{
      const breaks={};
      for(const field of el.querySelectorAll('[data-time]')){
        if(!field.value||!field.reportValidity())return;
        breaks[field.dataset.time]=Number(field.value);
      }
      closeSheet();
      set(st=>({...st,settings:{...st.settings,breaks,eatMinutes:breaks.dinner}}));
    };
  },
  travel:()=>{
    const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;
    const el=sheet(tr('Reseläge','Travel mode'),`<b>${esc(zone)} · ${fmtTime(Date.now())}</b><p>${t('Nästa byte')} · ${ctx.sched?.next?fmtFull(ctx.sched.next.start):'—'}</p><p>${t('Borsta och rengör')} · ${ctx.state.settings.cleanTimes.map(esc).join(' / ')}</p><p>${tr('Påminnelser följer telefonens lokala tid. Bytesdatum ligger kvar. Öppna appen när du har landat för att uppdatera tiderna.','Reminders use local time. Change dates stay fixed. Open the app after arrival to refresh reminders.')}</p><label class="switch">${tr('Meddela vid tidszonsbyte','Notify on time zone changes')}<input type="checkbox" ${ctx.state.settings.travelZone?'checked':''}></label>`);
    el.querySelector('input').onchange=e=>set(st=>({...st,settings:{...st.settings,travelZone:e.target.checked?zone:null}}));
  },
  'app-lock':async()=>{
    const bridge=plugin('WidgetData');
    const {enabled}=await bridge.lockStatus();
    const el=sheet(tr('Applås','App lock'),`<p>${tr('Låser appen när den lämnas. Widget, klocka och notiser förblir synliga.','Locks the app in the background. Widgets, watch and notifications remain visible.')}</p><button class="btn" data-lock>${enabled?tr('Stäng av','Disable'):tr('Aktivera','Enable')}</button>`);
    el.querySelector('[data-lock]').onclick=async()=>{try{await bridge.lockChange({enabled:!enabled});closeSheet();toast(t('Klart'));}catch{toast(tr('Låsinställningen ändrades inte.','Lock unchanged.'));}};
  },
  'choose-icon':()=>sheet(tr('Appikon','App icon'),['Original','Mint','Ocean','Sand','Coral'].map(name=>button('pick-icon',name,`data-name="${name}"`)).join('')),
  'pick-icon':async({name})=>{closeSheet();try{await plugin('WidgetData').chooseIcon({name});}catch{toast(tr('Ikonen kunde inte ändras.','Could not change icon.'));}}
});
