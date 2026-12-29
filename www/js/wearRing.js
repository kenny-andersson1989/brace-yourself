import { allowsMotion, motionPreference, previewMode, updateNumber } from './motion.js';
import { fmtDuration } from './dates.js';
import { mountComets } from './ringComets.js';
import { crystalRing } from './crystalRing.js';

const overviewStyle = 'classic'; // 'crystal' switches to animated reflections.

const clamp = n => Math.min(1, Math.max(0, n));
let last = null;

export function ringState({start, finish, worn, goal, at, interval}, now) {
  if (finish) {
    const left = finish - now;
    return {
      mode: left <= 0 ? 'expired' : 'break',
      urgent: left > 0 && left <= 300000,
      fraction: clamp(left / Math.max(1, finish-start))
    };
  }
  if (start) return {mode:'break', fraction:clamp((now-start)/Math.max(1,interval))};
  return {mode:'wear', fraction:clamp((worn+now-at)/Math.max(1,goal))};
}

// Local wall-clock position keeps 06, 12 and 18 aligned even on DST days.
export function clockPosition(time,day){
  const end=new Date(day);end.setDate(end.getDate()+1);
  if(time<=day)return 0;
  if(time>=+end)return 1;
  const d=new Date(time);
  return (d.getHours()*3600+d.getMinutes()*60+d.getSeconds()+d.getMilliseconds()/1000)/86400;
}
export function dayRingState(clock,now){
  const day=new Date(now);day.setHours(0,0,0,0);
  const from=clockPosition(Math.max(+day,clock.since||+day),+day);
  const fraction=clockPosition(now,+day);
  const intervals=(clock.out||[]).map(([s,e])=>({
    from:clockPosition(Math.max(+day,clock.since||+day,s),+day),
    to:clockPosition(Math.min(now,e??now),+day)
  })).filter(p=>p.to>p.from).sort((a,b)=>a.from-b.from);
  const breaks=[];
  for(const p of intervals){
    const previous=breaks.at(-1);
    if(previous && p.from<=previous.to)previous.to=Math.max(previous.to,p.to);
    else breaks.push({...p});
  }
  return {from,fraction,breaks};
}
function pauseArcs(breaks,width){
  return breaks.map(p=>`<circle cx="110" cy="110" r="91.5"
    stroke="white" stroke-width="${width}" pathLength="100" stroke-dasharray="${(p.to-p.from)*100} 100"
    stroke-dashoffset="${-p.from*100}" transform="rotate(-90 110 110)"/>`).join('');
}
function paintClock(ring,data,now){
  const state=dayRingState(data.clock,now);
  paint(ring,state.fraction,state.from);
  const mask=ring.querySelector('#pause-history-mask');
  const arcs=pauseArcs(state.breaks,ring.querySelector('.dial-progress').getAttribute('stroke-width'));
  if(mask.innerHTML!==arcs)mask.innerHTML=arcs;
}

// Fade through amber as time runs out. Short breaks also start mint.
export function pauseColor(fraction, light=false) {
  const palette=light ? [[195,57,51],[190,123,8],[6,140,113]] : [[255,116,111],[255,205,85],[111,239,201]];
  const phase=clamp(fraction*2)*2;
  const i=phase<1?0:1;
  return 'rgb('+palette[i].map((v,k)=>Math.round(v+(palette[i+1][k]-v)*(phase-i))).join(',')+')';
}

// The mask clips the coloured glass. Soft reflections continue over the empty rail.
export function glassRing(data) {
  const state=ringState(data,data.at);
  const clock=data.clock?dayRingState(data.clock,data.at):null;
  const fraction=clock?.fraction??state.fraction;
  const attributes=`data-mode-ring="${clock?'wear':state.mode}" ${clock?'data-clock=\''+JSON.stringify(data.clock)+'\'':''} data-time="${data.at}" data-worn="${data.worn}" data-goal="${data.goal}" data-out="${data.start}" data-until="${data.finish}" data-interval="${data.interval}"`;
  if(clock && overviewStyle==='crystal'){
    return crystalRing(attributes,clock,pauseArcs(clock.breaks,22));
  }
  const sparks=Array.from({length:8},(_,i)=>
    `<g transform="rotate(${i*45+18} 110 110)"><path class="ring-spark" style="--delay:${i*115}ms" d="M110 8l.8 2.4 2.4.8-2.4.8-.8 2.4-.8-2.4-2.4-.8 2.4-.8Z"/></g>`).join('');
  return `<svg class="glass-ring" ${attributes} viewBox="${clock?'-12 -12 244 244':'0 0 220 220'}" fill="none" aria-hidden="true">
    <defs>
      ${clock?`<mask id="pause-history-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="220" height="220">${pauseArcs(clock.breaks,14)}</mask>`:''}
      <linearGradient id="glass-color" x1="0" y1="0" x2="1" y2=".85">
        <stop stop-color="currentColor"/><stop offset=".48" class="ring-shade"/><stop offset="1" class="ring-tail" stop-color="currentColor"/>
      </linearGradient>
      <radialGradient id="glass-depth" gradientUnits="userSpaceOnUse" cx="110" cy="110" r="99">
        <stop offset=".85" stop-color="#fff" stop-opacity=".75"/>
        <stop offset=".866" stop-color="#06232b" stop-opacity=".45"/>
        <stop offset=".895" stop-color="currentColor" stop-opacity=".24"/>
        <stop offset=".93" stop-color="#fff" stop-opacity="0"/>
        <stop offset=".957" stop-color="#031b29" stop-opacity=".19"/>
        <stop offset=".98" stop-color="#fff" stop-opacity=".52"/>
        <stop offset="1" stop-color="currentColor" stop-opacity=".2"/>
      </radialGradient>
      <linearGradient id="light-trail">
        <stop stop-color="currentColor" stop-opacity="0"/>
        <stop offset=".58" stop-color="currentColor" stop-opacity=".46"/>
        <stop offset="1" stop-color="white"/>
      </linearGradient>
      <radialGradient id="glass-halo"><stop offset=".5" stop-color="currentColor" stop-opacity="0"/>
        <stop offset=".84" stop-color="currentColor" stop-opacity=".34"/>
        <stop offset="1" stop-color="currentColor" stop-opacity="0"/></radialGradient>
      <radialGradient id="glass-light"><stop stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/></radialGradient>
      <radialGradient id="glass-tip"><stop stop-color="white"/><stop offset=".28" stop-color="currentColor" stop-opacity=".9"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></radialGradient>
      <mask id="glass-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="220" height="220">
        <circle class="dial-progress" cx="110" cy="110" r="91.5" stroke="white" stroke-width="14" stroke-linecap="round"
          pathLength="100" stroke-dasharray="${(fraction-(clock?.from||0))*100} 100" stroke-dashoffset="${-(clock?.from||0)*100}" transform="rotate(-90 110 110)"/>
      </mask>
    </defs>
    <circle class="ring-halo" cx="110" cy="110" r="110" fill="url(#glass-halo)"/>
    <circle class="ring-track" cx="110" cy="110" r="91.5" stroke="var(--track)" opacity=".58" stroke-width="14"/>
    <circle class="track-depth" cx="110" cy="110" r="91.5" stroke="url(#glass-depth)" stroke-width="14"/>
    <g class="ring-fill" mask="url(#glass-mask)">
      <circle cx="110" cy="110" r="91.5" stroke="url(#glass-color)" stroke-width="15" opacity=".58"/>
      <circle cx="110" cy="110" r="91.5" stroke="url(#glass-depth)" stroke-width="15"/>
      <circle cx="110" cy="110" r="98" stroke="currentColor" opacity=".88" stroke-width="1"/>
      <circle cx="110" cy="110" r="85.1" stroke="currentColor" opacity=".94" stroke-width="1.25"/>
      <g class="ring-reflection">
        <ellipse cx="110" cy="14" rx="43" ry="5" fill="url(#glass-light)"/>
        <ellipse cx="110" cy="197" rx="31" ry="6" fill="url(#glass-light)" opacity=".6"/>
      </g>
      <g class="ring-wave"><ellipse cx="110" cy="18" rx="48" ry="16" fill="url(#glass-light)"/></g>
    </g>
    ${clock?`<g class="ring-pauses" mask="url(#pause-history-mask)">
      <circle cx="110" cy="110" r="91.5" stroke="var(--ring-break,#ffae67)" stroke-width="15"/>
      <circle cx="110" cy="110" r="91.5" stroke="url(#glass-depth)" stroke-width="15" opacity=".7"/>
      <circle cx="110" cy="110" r="98" stroke="#ffe2c5" stroke-width="1" opacity=".7"/>
      <circle cx="110" cy="110" r="85.1" stroke="#ffb16d" stroke-width="1.25"/>
    </g>`:''}
    <circle cx="110" cy="110" r="98.3"  stroke="currentColor" stroke-opacity=".33" stroke-width=".6"/>
    <circle cx="110" cy="110" r="85" stroke="currentColor" stroke-opacity=".28" stroke-width=".55"/>
    <g stroke="url(#glass-light)" stroke-width="1.1">
      <path d="M15.5 85 A97.75 97.75 0 0 1 77 18" />
      <path d="M182 156 A85.5 85.5 0 0 1 139 190" />
    </g>
    <g class="core-orbit">
      <path d="M37 55 A91.5 91.5 0 0 1 110 18.5" stroke="url(#light-trail)" stroke-width="2.1" stroke-linecap="round"/>
      <ellipse cx="106" cy="18.5" rx="19" ry="7" fill="url(#glass-tip)"/>
      <ellipse cx="108" cy="18.5" rx="7" ry="2.4" fill="url(#glass-light)"/>
    </g>
    <g class="ring-tip" transform="rotate(${360*fraction} 110 110)">
      <circle class="tip-glow" cx="110" cy="18.5" r="13" fill="url(#glass-tip)"/>
      <circle class="tip-ripple" cx="110" cy="18.5" r="4" stroke="currentColor" stroke-width=".85"/>
      <circle class="tip-core" cx="110" cy="18.5" r="3.3" fill="#fff" stroke="currentColor" stroke-width="1"/>
    </g>
    <g fill="currentColor">${sparks}</g>
    ${clock?`<g class="ring-hours" fill="var(--text)" text-anchor="middle" font-size="12.5" font-family="inherit">
      <text x="110" y="1">00</text><text x="222" y="114.5">06</text>
      <text x="110" y="228">12</text><text x="-2" y="114.5">18</text>
    </g>`:''}
  </svg>`;
}

function paint(ring, fraction, from=0) {
  ring.querySelector('.dial-progress').setAttribute('stroke-dasharray',Math.max(0,fraction-from)*100+' 100');
  ring.querySelector('.dial-progress').setAttribute('stroke-dashoffset',-from*100);
  const tip=ring.querySelector('.ring-tip');
  tip.style.transform='rotate('+360*fraction+'deg)';
  tip.style.opacity=fraction>0 && fraction<1 ? 1 : 0;
  ring.querySelector('.ring-fill').style.opacity=fraction>0 ? 1 : 0;
}

function applyState(ring, state) {
  if (state.mode==='break') {
    const color=pauseColor(state.fraction,document.documentElement.dataset.mode==='light');
    ring.parentElement.style.setProperty('--break-tint',color);
    last?.comets?.tint(color);
  }
  if (ring.dataset.modeRing!==state.mode) {
    ring.dataset.modeRing=state.mode;
    last?.comets?.refresh();
  }
  ring.classList.toggle('last-minutes',!!state.urgent);
  paint(ring,state.fraction);
}

function paintPercent(ring,fraction){
  const label=ring.parentElement.querySelector('[data-wear-pct]');
  const value=Math.floor(fraction*100)+'%';
  if(label && label.textContent!==value)label.textContent=value;
}

export function unmountRing() {
  last?.comets?.stop();
  last=null;
}

export function mountRing(first, onGoal) {
  last?.comets?.stop();
  const ring=document.querySelector('.glass-ring');
  if(!ring){last=null;return;}
  const d=ring.dataset;
  const data={start:+d.out, finish:+d.until, worn:+d.worn, goal:+d.goal, at:+d.time, interval:+d.interval,clock:d.clock?JSON.parse(d.clock):null};
  const state=ringState(data,Date.now());
  const prev=last?.state;
  const changed=!first && prev && prev.mode!==state.mode;
  const extended=!first && data.finish && last?.data.finish && data.finish>last.data.finish;
  const reached=state.mode==='wear' && state.fraction===1 && onGoal();
  const session=last={ring,data,state,onGoal,animating:false};
  if(data.clock)paintClock(ring,data,Date.now());
  else applyState(ring,state);
  if(previewMode==='ring')ring.classList.add('preview-orbits');
  if(!ring.classList.contains('crystal'))session.comets=mountComets(ring,motionPreference);
  // Keep the reflections in phase across the automatic 30-second redraw.
  const now=Date.now();
  const card=ring.closest('.dial-card');
  for(const [name,period] of Object.entries({orbit:22000,energy:6600,pulse:2400,sweep:14500,spectrum:26000,aurora:28000})){
    card.style.setProperty('--'+name+'-offset',-(now%period)+'ms');
  }
  if(data.clock){
    if(reached && allowsMotion())ring.classList.add('ring-success');
    return;
  }
  if(state.mode==='break')ring.classList.add('draining');
  if(!allowsMotion() || document.hidden)return;
  if(reached)ring.classList.add('ring-success');
  if(!changed&&!first&&!extended)return;
  ring.classList.remove('draining');
  const intro=first && state.mode==='wear';
  const from=(changed||extended)?prev.fraction:0;
  const duration=intro?1400:850;
  if(changed){
    ring.dataset.modeRing=prev.mode;
    ring.getBoundingClientRect();
    ring.dataset.modeRing=state.mode;
    if(state.mode==='wear')ring.classList.add('ring-return');
  }
  const number=ring.parentElement.querySelector('.dial-text strong');
  const started=performance.now();
  session.animating=true;
  function frame(time){
    if(!ring.isConnected || last!==session)return;
    const t=!allowsMotion() || document.hidden ? 1 : clamp((time-started)/duration);
    const eased=t*t*(3-2*t);
    const current=ringState(data,Date.now());
    if(intro){
      number.textContent=fmtDuration(data.worn*eased,{short:true});
      paintPercent(ring,current.fraction*eased);
    }
    paint(ring,from+(current.fraction-from)*eased);
    if(t<1)requestAnimationFrame(frame);
    else {
      session.animating=false;
      if(current.mode==='break')ring.classList.add('draining');
    }
  }
  frame(started);
}

// Progress and elapsed time remain on the existing one-second timer.
export function tickRing(now) {
  if(!last?.ring.isConnected || last.animating)return;
  const {ring,data,state,onGoal}=last;
  const next=ringState(data,now);
  if(next.mode==='wear'){
    paintPercent(ring,next.fraction);
    updateNumber(ring.parentElement.querySelector('.dial-text strong'),fmtDuration(data.worn+now-data.at,{short:true}));
  }
  if(next.mode==='wear' && next.fraction===1 && state.fraction<1){
    if(onGoal())ring.classList.add('ring-success');
  }
  if(data.clock)paintClock(ring,data,now);
  else applyState(ring,next);
  last.state=next;
}
