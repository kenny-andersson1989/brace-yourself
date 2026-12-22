// Första starten: antal skenor, vilken man har nu, intervall och bärtidsmål.

import { ctx, set, register } from '../core.js';
import * as store from '../store.js';
import { esc, icon, toast } from '../ui.js';
import { todayStr, fmtFull, fmtDay } from '../dates.js';
import { schedule } from '../schedule.js';
import { tr } from '../changes.js';
import { trayRenderer } from '../trayRenderer.js';
import { allowsMotion } from '../motion.js';
import { requestPermission, reschedule } from '../notify.js';
import { isNative } from '../native.js';
import { t, getLang } from '../i18n.js';

export function aligner() {
  return '<img class="clear-tray" src="clear-aligner.png" alt="">';
}

const form = { total: 20, current: 1, startedOn: todayStr(), interval: 10, wearGoal: 22, changeTime: '20:00', midnight: false, step: 0, custom:false };

// Draw the short arrival once; the idle screen does not run a rendering loop.
export function mounted() {
  const canvas=document.querySelector('.welcome-tray canvas');
  if(!canvas)return;
  const renderer=trayRenderer(canvas);
  if(!renderer)return;
  const start=performance.now();
  function turn(now) {
    if(!canvas.isConnected)return;
    const t=allowsMotion() && !document.hidden ? Math.min(1,Math.max(0,(now-start)/1350)) : 1;
    const curve=(1-t)**3;
    renderer.draw(-1.22*curve,.68+.58*curve,t<1);
    canvas.parentElement.classList.add('ready');
    if(t<1)requestAnimationFrame(turn);
  }
  requestAnimationFrame(turn);
}

export function render() {
  const f = form;
  if (f.step === 0) {
    return `
      <div class="welcome">
        <div class="wordmark"><span class="brand-orbit" aria-hidden="true"></span>Brace Yourself</div>
        <div class="welcome-tray" aria-hidden="true">${aligner()}<canvas></canvas></div>
        <div class="welcome-copy">
          <h1>${t('Din behandling.')}<br><em>${t('En dag i taget.')}</em></h1>
          <p>${t('Håll koll på bärtiden, se nästa skenbyte och följ ditt leende i bilder.')}</p>
        </div>
        <div class="privacy-line">${icon('shield',16)} ${t('Inget konto behövs. Dina bilder sparas lokalt.')}</div>
        <button class="btn block" data-act="setup-next">${t('Kom igång')} ${icon('chevron',17)}</button>
        <div class="seg" role="group" aria-label="${t('Språk')}" style="align-self:center">${[['sv', 'Svenska'], ['en', 'English']].map(([v, txt]) => `<button type="button" aria-pressed="${getLang() === v}" data-act="lang" data-v="${v}">${txt}</button>`).join('')}</div>
      </div>`;
  }

  const titles=[null,tr('Dina skenor','Your aligners'),tr('Din dagliga rutin','Your daily routine'),tr('Din behandlingsplan','Your treatment plan')];
  return `<div class="setup-page">
    <div class="setup-top">
      <button class="iconbtn" data-act="setup-back" aria-label="${tr('Tillbaka','Back')}">${icon('back')}</button>
      <div class="step-dots" aria-hidden="true">${[1,2,3].map(n=>`<i class="${n<=f.step?'filled':''}"></i>`).join('')}</div>
      <span class="num small soft">${f.step} / 3</span>
    </div>
    <h1>${titles[f.step]}</h1>
    ${f.step===1 ? alignerFields(f) : f.step===2 ? routineFields(f) : summary(f)}
    <div class="setup-actions">${f.step===3 ? finishButtons() :
      `<button class="btn block" data-act="setup-next">${f.step===1 ? tr('Fortsätt','Continue') : tr('Visa min plan','Preview my plan')} ${icon('chevron',17)}</button>`}
    </div>
  </div>`;
}

function alignerFields(f) {
  return `
    <div class="card">
      <div class="field">
        <label for="f-total">${t('Hur många skenor har du totalt?')}</label>
        <div class="stepper">
          <button type="button" data-act="setup-step" data-k="total" data-d="-1" aria-label="${t('En färre')}">−</button>
          <input class="input num" id="f-total" type="number" inputmode="numeric" min="1" max="120" value="${f.total}" data-bind="total">
          <button type="button" data-act="setup-step" data-k="total" data-d="1" aria-label="${t('En fler')}">+</button>
        </div>
      </div>
      <div class="field">
        <label for="f-current">${t('Vilken skena använder du nu?')}</label>
        <div class="stepper">
          <button type="button" data-act="setup-step" data-k="current" data-d="-1" aria-label="${t('En tidigare')}">−</button>
          <input class="input num" id="f-current" type="number" inputmode="numeric" min="1" value="${f.current}" data-bind="current">
          <button type="button" data-act="setup-step" data-k="current" data-d="1" aria-label="${t('En senare')}">+</button>
        </div>
      </div>
      <div class="field">
        <label for="f-start">${t('När började du med den?')}</label>
        <input class="input" id="f-start" type="date" value="${f.startedOn}" max="${todayStr()}" data-bind="startedOn">
      </div>
    </div>
    <label class="switch card"><span><span class="title">${t('Räkna från midnatt')}</span>
      <span class="small muted" style="display:block">${t('Annars börjar bärtiden nu. Tidigare pauser kan fyllas i på Överblick.')}</span></span>
      <input type="checkbox" data-bind="midnight" ${f.midnight?'checked':''}></label>`;
}

function routineFields(f) {
  const intervals = [7,10,14];
  return `<div class="card">
      <div class="field">
        <span class="label">${t('Hur ofta byter du skena?')}</span>
        <div class="seg" role="group" aria-label="${t('Bytesintervall')}">
          ${intervals.map((d) => `<button type="button" aria-pressed="${!f.custom && f.interval === d}" data-act="setup-set" data-k="interval" data-v="${d}">${t`${d} dagar`}</button>`).join('')}
          <button type="button" aria-pressed="${f.custom}" data-act="setup-custom">${t('Annat')}</button>
        </div>
        ${f.custom ? `<input class="input num" type="number" min="1" max="60" value="${f.interval}" data-bind="interval" aria-label="${t('Antal dagar per skena')}">` : ''}
      </div>
      <div class="field">
        <span class="label">${t('Hur många timmar om dygnet ska skenan sitta i?')}</span>
        <div class="seg" role="group" aria-label="${t('Bärtidsmål')}">
          ${[20, 21, 22].map((h) => `<button type="button" aria-pressed="${f.wearGoal === h}" data-act="setup-set" data-k="wearGoal" data-v="${h}">${t`${h} t`}</button>`).join('')}
        </div>
      </div>
      <div class="field">
        <label for="f-time">${t('Vilken tid på dagen byter du helst?')}</label>
        <input class="input" id="f-time" type="time" value="${f.changeTime}" data-bind="changeTime">
        <span class="small muted">${t('Följ tiderna i din behandlingsplan.')}</span>
      </div>
    </div>
  `;
}

function draft(f) {
  return store.setup({...ctx.state,wearSince:f.midnight ? null : Date.now()},f);
}

function summary(f) {
  const s=schedule(draft(f),todayStr());
  return `<div class="card plan-review">
    <span class="small soft">${tr('Beräknat slutdatum','Estimated finish')}</span>
    <strong>${esc(fmtFull(s.finishDate))}</strong>
    <div class="between"><span>${t('Skena')}</span><b>${f.current} ${tr('av','of')} ${f.total}</b></div>
    ${s.next?`<div class="between"><span>${t('Nästa byte')}</span><b>${esc(fmtDay(s.next.start))} · ${esc(f.changeTime)}</b></div>`:''}
    <div class="between"><span>${t('Bärtidsmål')}</span><b>${f.wearGoal} ${t('t')}</b></div>
  </div>
  <div class="setup-note">
    ${icon(isNative()?'bell':'timer',22)}
    <p>${isNative()?tr('Vill du få en notis när pausen är slut, när det är dags att byta skena och inför besök? Du kan välja påminnelser i Inställningar.','Get notified when breaks end, it’s time to switch aligners or an appointment is coming up. Choose reminders in Settings.'):
    tr('När du tar ut skenan kan du vrida på paushjulet. Du ser direkt när det är dags att sätta i den igen.','When you take your aligner out, turn the dial to see when to put it back in.')}</p>
  </div>`;
}

function finishButtons() {
  if(!isNative())return `<button class="btn block" data-act="setup-done">${t('Spara och fortsätt')}</button>`;
  return `<button class="btn block" data-act="setup-done" data-notify="yes">${tr('Aktivera påminnelser','Enable reminders')}</button>
    <button class="plain" data-act="setup-done">${tr('Fortsätt utan påminnelser','Continue without reminders')}</button>`;
}

function valid(f) {
  if(f.step===0)return true;
  const ok=[f.total,f.current].every(Number.isInteger) && f.total>=1 && f.total<=120 && f.current>=1 && f.current<=f.total && f.startedOn && f.startedOn<=todayStr();
  if(!ok){
    toast(tr('Kontrollera antalet skenor, aktuell skena och startdatum.','Check the aligner count, current aligner and date.'));
    return false;
  }
  if(f.step>=2 && !(Number.isInteger(f.interval) && f.interval>=1 && f.interval<=60 && f.changeTime)){
    toast(tr('Välj 1–60 dagar och en tid för byte.','Choose 1–60 days and a change time.'));
    return false;
  }
  return true;
}

function advance(delta) {
  form.step=Math.max(0,Math.min(3,form.step+delta));
  ctx.render({scrollTop:true});
  document.getElementById('view').focus({preventScroll:true});
}

register({
  'setup-next':()=>{if(valid(form))advance(1);},
  'setup-back':()=>advance(-1),
  'setup-step':({k,d})=>{
    form[k]=Math.max(1,Math.min(k==='current'?form.total:120,Number(form[k])+Number(d)));
    form.current=Math.min(form.current,form.total);
    ctx.render();
  },
  'setup-set':({k,v})=>{
    if(k==='interval')form.custom=false;
    form[k]=Number(v);
    ctx.render();
  },
  'setup-custom':()=>{ form.custom=true;ctx.render(); },
  'setup-done':async({notify})=>{
    if(ctx.state.setupDone || form.step!==3 || !valid(form))return;
    const next=draft(form);
    next.settings.deferNotifications=isNative() && !notify;
    ctx.tab='idag';
    set(next);
    if(isNative() && notify){
      try{
        if(await requestPermission()==='granted')await reschedule(ctx.state);
        else toast(t('Påminnelser är avstängda. Du kan slå på dem i iPhonens inställningar.'));
      }catch{toast(tr('Kontrollera notiser i Inställningar.','Check notifications in Settings.'));}
    }
  },
});

export function bind(el) {
  const k = el.dataset.bind;
  form[k] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Number(el.value) : el.value;
}

export function resetForm() {
  Object.assign(form, { custom:false, total: 20, current: 1, startedOn: todayStr(), interval: 10, wearGoal: 22, changeTime: '20:00', midnight: false, step: 0 });
}
