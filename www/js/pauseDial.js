import { tr } from './changes.js';
import { fmtTime, fmtDuration, todayStr, parseDate } from './dates.js';
import { arcMinutes, dialDelta, projectedGoal, forecast, maxPause, preferredPause } from './routine.js';
import { haptic, isNative } from './native.js';
import { icon, openSheet } from './ui.js';
import { t } from './i18n.js';

const clamp = n => Math.max(1, Math.min(maxPause, Math.round(n)));

function face() {
  const ticks = Array.from({length:60}, (_,i) =>
    `<path transform="rotate(${i*6} 120 120)" d="M120 32v${i%5 ? 4 : 9}" opacity="${i%5 ? .32 : .85}"/>`).join('');
  return `<svg viewBox="0 0 240 240" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="dial-tint" x1="0" x2="1" y1="0" y2="1">
        <stop stop-color="var(--green)"/><stop offset="1" stop-color="var(--ring-end,var(--accent))"/>
      </linearGradient>
    </defs>
    <circle cx="120" cy="120" r="101" stroke="var(--track)" stroke-width="12"/>
    <circle cx="120" cy="120" r="101" stroke="url(#dial-tint)" stroke-width="12" stroke-linecap="round"
      transform="rotate(-90 120 120)" pathLength="60" data-arc/>
    <circle cx="120" cy="120" r="106" stroke="white" opacity=".21"/>
    <g stroke="var(--soft)" stroke-linecap="round" stroke-width="1.7">${ticks}</g>
    <g data-hand><circle cx="120" cy="19" r="12" fill="var(--green)" stroke="var(--green-ink)" stroke-opacity=".45"/>
      <circle cx="120" cy="19" r="6" fill="white"/></g>
  </svg>`;
}

export function goalText(state,end,now=Date.now()) {
  const goal=projectedGoal(state,end,now);
  if(goal.reached)return tr('Dagens mål är nått','Daily goal reached');
  if(goal.short && state.wearSince>+parseDate(todayStr(new Date(now))) && projectedGoal(state,now,now).short)
    return t`Första dagen räknas från ${fmtTime(state.wearSince)}`;
  if(goal.short)return fmtDuration(Math.max(goal.short,60000))+tr(' under målet idag',' short of today’s goal');
  return tr('Mål kl ','Goal at ')+fmtTime(goal.at);
}

export function openPauseDial(state, start) {
  const title = tr('Hur lång paus?', 'How long is your break?');
  const label = tr('Paus i minuter','Break in minutes');
  let value = preferredPause(state.settings);
  let timer, lastMinute;
  const panel = openSheet(`
    <div class="between"><h2 class="h2">${title}</h2>
      <button class="iconbtn" data-act="close-sheet" aria-label="${t('Stäng')}">${icon('close')}</button></div>
    <form class="pause-form">
      <div class="dial-controls">
        <button type="button" class="iconbtn" data-step="-1" aria-label="${tr('En minut kortare','One minute less')}">−</button>
        <div class="pause-wheel">
          ${face()}
          <div class="pause-value">
            <input id="pause-minutes" class="num" aria-label="${label}" type="number" step="1" inputmode="numeric" min="1" max="${maxPause}" required value="${value}">
            <label for="pause-minutes">${tr('minuter','minutes')}</label>
            <span class="num" data-until></span>
          </div>
        </div>
        <button type="button" class="iconbtn" data-step="1" aria-label="${tr('En minut längre','One minute more')}">+</button>
      </div>
      <p class="small soft">${tr('Ett varv = 60 minuter. Fortsätt snurra för en längre paus, eller tryck på siffran.','One turn = 60 minutes. Keep turning for a longer break, or tap the number.')}</p>
      <div class="pause-impact" role="status" aria-live="polite"></div>
      <button class="btn block" type="submit">${tr('Starta paus','Start break')}</button>
      <p class="muted small">${isNative()?tr('Med notiser på får du en påminnelse när pausen är slut.','With notifications on, you’ll get a reminder when your break ends.'):t('Påminnelser skickas bara i iPhone-appen.')}</p>
    </form>`, { label:title, onClose:()=>clearInterval(timer) });
  panel.classList.add('pause-panel');
  const find = q => panel.querySelector(q);
  const input = find('input'), wheel = find('.pause-wheel'), impact = find('.pause-impact');
  function paint() {
    const now = Date.now(), end = now + value*60000;
    lastMinute = Math.floor(now/60000);
    find('label').textContent = value===1 ? tr('minut','minute') : tr('minuter','minutes');
    find('[type=submit]').disabled=false;
    const {left,over} = forecast(state,end,now);
    find('[data-arc]').setAttribute('stroke-dasharray', arcMinutes(value)+' 60');
    find('[data-hand]').setAttribute('transform','rotate('+value*6+' 120 120)');
    const tomorrow = todayStr(new Date(end)) !== todayStr(new Date(now));
    find('[data-until]').textContent = (tomorrow ? tr('I morgon ','Tomorrow ') : tr('Till ','Until ')) + fmtTime(end);
    impact.classList.toggle('over-budget',!!over);
    const msg = over ? tr('Över dagens paustid med ','Over today’s break time by ')+fmtDuration(Math.max(60000,over))
      : tr('Paustid kvar efteråt · ','Break time left afterwards · ')+fmtDuration(left);
    impact.textContent = msg;
    const goal=document.createElement('small');
    goal.textContent=goalText(state,end,now);
    impact.append(goal);
    input.setAttribute('aria-valuetext',fmtDuration(value*60000));
    for (const b of panel.querySelectorAll('[data-step]')) b.disabled=value===(+b.dataset.step<0?1:maxPause);
  }
  function update(n,fromInput=false) {
    const old=value;
    value=clamp(n);
    if(!fromInput)input.value=value;
    if(!fromInput && Math.floor(old/5)!==Math.floor(value/5))haptic();
    paint();
  }
  input.onfocus=()=>input.select();
  input.oninput=()=>{
    if(input.validity.valid)update(input.valueAsNumber,true);
    else {
      find('[type=submit]').disabled=true;
      find('[data-until]').textContent='–';
      input.removeAttribute('aria-valuetext');
      impact.textContent=tr('Välj 1–1 440 minuter','Choose 1–1,440 minutes');
    }
  };
  for (const b of panel.querySelectorAll('[data-step]')) b.onclick=()=>update(value+Number(b.dataset.step));
  function minute(e,r=wheel.getBoundingClientRect()) {
    const x=e.clientX-r.left-r.width/2, y=e.clientY-r.top-r.height/2;
    if(Math.hypot(x,y)<r.width*.23)return null;
    return (Math.atan2(x,-y)*30/Math.PI+60)%60;
  }
  let drag;
  wheel.onpointerdown=e=>{
    if(!e.isPrimary || e.button!==0 || e.target.closest('.pause-value'))return;
    const pos=minute(e);
    if(pos===null)return;
    e.preventDefault();
    input.blur();
    wheel.setPointerCapture(e.pointerId);
    // Every drag is relative to the chosen duration, including after lifting a finger.
    // Do not jump back into the current hour when grabbing elsewhere on the ring.
    drag={id:e.pointerId,pos,raw:value,x:e.clientX,y:e.clientY,bounds:wheel.getBoundingClientRect(),moved:false};
  };
  wheel.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return;
    if(!drag.moved && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<4)return;
    drag.moved=true;
    const pos=minute(e,drag.bounds);
    if(pos===null)return;
    drag.raw=Math.max(1,Math.min(maxPause,drag.raw+dialDelta(drag.pos,pos)));
    drag.pos=pos;
    if(Math.round(drag.raw)!==value)update(drag.raw);
  };
  wheel.onpointerup=e=>{
    if(drag?.id!==e.pointerId)return;
    if(!drag.moved){
      const pos=minute(e);
      if(pos!==null){
        const delta=dialDelta(arcMinutes(value),pos);
        update(value+(delta===-30?30:delta));
      }
    }
    drag=null;
    if(wheel.hasPointerCapture(e.pointerId))wheel.releasePointerCapture(e.pointerId);
  };
  wheel.onlostpointercapture=wheel.onpointercancel=()=>{drag=null;};
  wheel.addEventListener('wheel',e=>{
    if(!e.deltaY)return;
    e.preventDefault();
    update(value-Math.sign(e.deltaY));
  },{passive:false});
  find('form').onsubmit=e=>{
    e.preventDefault();
    if(input.validity.valid && panel.isConnected)start(input.valueAsNumber);
  };
  paint();
  timer=setInterval(()=>{
    if(!panel.isConnected)return clearInterval(timer);
    if(input.validity.valid && lastMinute!==Math.floor(Date.now()/60000))paint();
  },10000);
}
