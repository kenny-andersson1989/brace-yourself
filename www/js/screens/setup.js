// Första starten: antal skenor, vilken man har nu, intervall och bärtidsmål.

import { ctx, set, register } from '../core.js';
import * as store from '../store.js';
import { esc, icon, toast } from '../ui.js';
import { todayStr, fmtFull, addDays } from '../dates.js';
import { requestPermission, reschedule } from '../notify.js';
import { isNative } from '../native.js';
import { t, getLang } from '../i18n.js';

// Genomskinlig skena byggd av spegelvända, individuella tandfickor.
export function aligner() {
  const pockets = [[18,116,38,47,-7],[52,108,32,43,-17],[78,92,28,40,-30],[95,71,26,34,-38],[106,50,24,30,-33],[113,30,22,26,-26],[117,12,20,23,-23]];
  const side = pockets.map(([x,y,w,h,r]) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${w/40} ${h/48})">
    <path d="M-19 0Q-16 -9 -6 -5Q0 -2 9 -6Q19 -8 19 2L17 32Q16 42 8 43L-11 43Q-19 42 -19 32Z" fill="url(#ice)" stroke="currentColor" stroke-opacity=".7"/>
    <path d="M-18 2Q-4 12 18 2M-15 9L-14 32Q-14 39 -8 39H9" stroke="white" opacity=".8" fill="none" stroke-width="1.6"/>
    <path d="M-9 10L-7 32M13 8L12 34" stroke="white" opacity=".22" stroke-width="4"/>
  </g>`).reverse().join('');
  return `<svg class="aligner" viewBox="-170 -15 340 205" aria-hidden="true">
    <defs><linearGradient id="ice" x2="1" y2=".35"><stop stop-color="currentColor" stop-opacity=".6"/><stop offset=".27" stop-color="white" stop-opacity=".42"/><stop offset=".63" stop-color="currentColor" stop-opacity=".08"/><stop offset="1" stop-color="currentColor" stop-opacity=".65"/></linearGradient></defs>
    <g transform="rotate(-10 0 84)"><g transform="scale(-1 1)">${side}</g>${side}</g>
    <path d="M-74 26q0 12 -11 13q11 0 11 13q1 -13 11 -13q-11 -1 -11 -13M122 114q0 8 -8 9q8 0 8 9q1 -9 8 -9q-8 -1 -8 -9" fill="currentColor"/>
  </svg>`;
}

const form = { total: 20, current: 1, startedOn: todayStr(), interval: 10, wearGoal: 22, changeTime: '20:00', midnight: false, step: 0 };

function orbit() {
  const ticks=Array.from({length:60},(_,i)=>`<path transform="rotate(${6*i} 170 142)" d="M170 24v${i%5===0?9:4}" stroke="currentColor" opacity="${i%5===0 ? 0.52 : 0.22}" stroke-linecap="round" stroke-width="1.5"/>`).join('');
  return `<svg class="orbit-art" aria-hidden="true" viewBox="0 0 340 284">
    <defs>
      <linearGradient id="trackA" x1="0" x2="1" y1="0" y2="1">
        <stop stop-color="#bfffe8"/><stop offset=".45" stop-color="#56e4bd"/><stop offset="1" stop-color="#098478"/>
      </linearGradient>
      <linearGradient id="trackB" x1="0" x2="1" y1="1" y2="0">
        <stop stop-color="#4265ad"/><stop offset=".5" stop-color="#82c7ff"/><stop offset="1" stop-color="#bdfbff"/>
      </linearGradient>
      <radialGradient id="glass" cx=".28" cy=".2" r=".92">
        <stop stop-color="#fff" stop-opacity=".85"/><stop offset=".46" stop-color="#b8ffe6" stop-opacity=".22"/><stop offset="1" stop-color="#42a699" stop-opacity=".08"/>
      </radialGradient>
      <path id="spark" d="M0 -12Q1 -1 10 0Q1 1 0 12Q-1 1 -10 0Q-1 -1 0 -12"/>
    </defs>
    ${ticks}
    <circle cx="170" cy="142" r="95" fill="none" stroke="var(--track)" stroke-width="17" opacity=".66"/>
    <circle cx="170" cy="142" r="70" fill="none" stroke="var(--track)" stroke-width="14" opacity=".55"/>
    <g transform="rotate(-90 170 142)" stroke-linecap="round" fill="none">
      <circle class="orbit-sweep" cx="170" cy="142" r="95" stroke="url(#trackA)" stroke-width="17" stroke-dasharray="489 600"/>
      <circle class="orbit-sweep inner" cx="170" cy="142" r="70" stroke="url(#trackB)" stroke-width="14" stroke-dasharray="276 442"/>
    </g>
    <circle cx="84" cy="102" r="6" fill="#e1fff6"/>
    <circle cx="120" cy="191" r="4.5" fill="#e3f7ff"/>
    <g class="orbit-core"><circle cx="170" cy="142" r="45" fill="url(#glass)" stroke="var(--accent)" stroke-opacity=".38"/>
      <path d="M150 143l13 13 27-29" stroke="var(--accent)" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    </g>
    <g fill="var(--accent)"><use href="#spark" transform="translate(284 59)"/><use href="#spark" transform="translate(299 77) scale(.5)"/><use href="#spark" transform="translate(54 218) scale(.75)"/></g>
  </svg>`;
}

export function render() {
  const f = form;
  if (f.step === 0) {
    return `
      <div class="welcome">
        <div class="wordmark"><span class="brand-orbit" aria-hidden="true"></span>Brace Yourself</div>
        ${orbit()}
        <div class="welcome-copy">
          <h1>${t('Din behandling.')}<br><em>${t('En dag i taget.')}</em></h1>
          <p>${t('Håll koll på bärtiden, se nästa skenbyte och följ ditt leende i bilder.')}</p>
        </div>
        <div class="privacy-line">${icon('shield',16)} ${t('Inget konto behövs. Dina bilder sparas lokalt.')}</div>
        <button class="btn block" data-act="setup-next">${t('Kom igång')} ${icon('chevron',17)}</button>
        <div class="seg" role="group" aria-label="${t('Språk')}" style="align-self:center">${[['sv', 'Svenska'], ['en', 'English']].map(([v, txt]) => `<button type="button" aria-pressed="${getLang() === v}" data-act="lang" data-v="${v}">${txt}</button>`).join('')}</div>
      </div>`;
  }
  const intervals = [7, 10, 14];
  return `
    <h1 class="lead" style="padding-top:8px">${t('Din <b>behandling</b>')}</h1>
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
    <div class="card">
      <div class="field">
        <span class="label">${t('Hur ofta byter du skena?')}</span>
        <div class="seg" role="group" aria-label="${t('Bytesintervall')}">
          ${intervals.map((d) => `<button type="button" aria-pressed="${f.interval === d}" data-act="setup-set" data-k="interval" data-v="${d}">${t`${d} dagar`}</button>`).join('')}
          <button type="button" aria-pressed="${!intervals.includes(f.interval)}" data-act="setup-custom">${t('Annat')}</button>
        </div>
        ${!intervals.includes(f.interval) ? `<input class="input num" type="number" min="1" max="60" value="${f.interval}" data-bind="interval" aria-label="${t('Antal dagar per skena')}">` : ''}
        <span class="small muted">${t('Vanligast är var 10:e dag. Följ det din tandläkare har sagt.')}</span>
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
    <label class="switch card"><span><span class="title">${t('Räkna från midnatt')}</span>
      <span class="small muted" style="display:block">${t('Annars börjar bärtiden nu. Tidigare pauser kan fyllas i under Logg.')}</span></span>
      <input type="checkbox" data-bind="midnight" ${f.midnight?'checked':''}></label>
    ${summary()}
    <button class="btn block" data-act="setup-done">${t('Spara och fortsätt')}</button>`;
}

function summary() {
  const f = form;
  const total = Number(f.total), cur = Number(f.current), iv = Number(f.interval);
  if (!(total >= 1 && cur >= 1 && cur <= total && iv >= 1 && f.startedOn)) {
    return `<p class="small" style="color:var(--warn)">${t('Kontrollera siffrorna: skenan du har nu kan inte vara högre än det totala antalet.')}</p>`;
  }
  const next = addDays(f.startedOn, iv);
  const lastStart = addDays(f.startedOn, iv * (total - cur));
  const last = addDays(lastStart, iv);
  return `<div class="milestones" aria-live="polite">
    ${cur+1 < total ? `<div><span>${t('Nästa byte')}</span><b>${esc(fmtFull(next))}</b></div>` : ''}
    <div><span>${t`Start för skena ${total}`}</span><b>${esc(fmtFull(lastStart))}</b></div>
    <div><span>${t('Sista skenan klar')}</span><b>${esc(fmtFull(last))}</b></div>
  </div>`;
}

register({
  'setup-next': () => { form.step = 1; ctx.render({ scrollTop: true }); },
  'setup-step': ({ k, d }) => {
    form[k] = Math.max(1, Number(form[k]) + Number(d));
    if (k === 'total' && form.current > form.total) form.current = form.total;
    ctx.render();
  },
  'setup-set': ({ k, v }) => { form[k] = Number(v); ctx.render(); },
  'setup-custom': () => { form.interval = 5; ctx.render(); },
  'setup-done': async () => {
    const f = form;
    const total = Number(f.total), current = Number(f.current), interval = Number(f.interval);
    if (!([total, current, interval].every(Number.isInteger) && total <= 120 && interval <= 60 && f.changeTime && f.startedOn <= todayStr() && total >= 1 && current >= 1 && current <= total && interval >= 1 && f.startedOn)) {
      toast(t('Kontrollera siffrorna')); return;
    }
    set(store.setup({...ctx.state, wearSince: f.midnight ? null : Date.now()}, { total, interval, current, startedOn: f.startedOn, wearGoal: Number(f.wearGoal), changeTime: f.changeTime }));
    if (isNative()) {
      const p = await requestPermission();
      if (p === 'granted') reschedule(ctx.state);
      else toast(t('Påminnelser är avstängda. Du kan slå på dem i iPhonens inställningar.'));
    }
    ctx.tab = 'idag';
    ctx.render({ scrollTop: true });
  },
});

// Fält med data-bind uppdaterar formuläret medan man skriver.
// Sammanfattningen ritas om när fältet lämnas (change), inte vid varje tangent.
export function bind(el) {
  const k = el.dataset.bind;
  form[k] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Number(el.value) : el.value;
}

export function resetForm() {
  Object.assign(form, { total: 20, current: 1, startedOn: todayStr(), interval: 10, wearGoal: 22, changeTime: '20:00', midnight: false, step: 0 });
}
