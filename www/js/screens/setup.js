// Första starten: antal skenor, vilken man har nu, intervall och bärtidsmål.

import { ctx, set, register } from '../core.js';
import * as store from '../store.js';
import { esc, icon, toast } from '../ui.js';
import { todayStr, fmtLong, addDays } from '../dates.js';
import { requestPermission, reschedule } from '../notify.js';
import { isNative } from '../native.js';
import { t, getLang } from '../i18n.js';

const form = { total: 20, current: 1, startedOn: todayStr(), interval: 10, wearGoal: 22, changeTime: '20:00', step: 0 };

export function render() {
  const f = form;
  if (f.step === 0) {
    return `
      <div style="flex:1;display:flex;flex-direction:column;justify-content:center;gap:20px;min-height:70vh">
        <span class="badge" style="width:56px;height:56px;border-radius:18px">${icon('tooth', 28)}</span>
        <h1 class="lead" style="padding:0;font-size:32px">${t('Håll koll på dina <b>skenor</b>, din <b>bärtid</b> och dina <b>framsteg</b>.')}</h1>
        <p class="soft">${t('Skriv in hur många skenor du har och hur ofta du byter. Appen räknar ut alla datum, påminner dig i tid och flyttar schemat om du behåller en skena längre.')}</p>
        <p class="small muted">${t('Allt sparas bara på din telefon.')}</p>
        <button class="btn block" data-act="setup-next">${t('Kom igång')}</button>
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
        <span class="small muted">${t('Byt gärna på kvällen. En ny skena trycker mest de första timmarna, och då sover du.')}</span>
      </div>
    </div>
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
  const last = addDays(f.startedOn, iv * (total - cur + 1));
  return `<p class="soft" style="padding:0 4px">${cur < total
    ? t`Nästa byte blir <b class="nowrap">${esc(fmtLong(next))}</b>, och sista skenan är klar <b class="nowrap">${esc(fmtLong(last))}</b>.`
    : t`Det här är din sista skena. Den är klar <b class="nowrap">${esc(fmtLong(last))}</b>.`}</p>`;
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
    if (!(total >= 1 && current >= 1 && current <= total && interval >= 1 && f.startedOn)) {
      toast(t('Kontrollera siffrorna')); return;
    }
    set(store.setup(ctx.state, { total, interval, current, startedOn: f.startedOn, wearGoal: Number(f.wearGoal), changeTime: f.changeTime }));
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
  form[k] = el.type === 'number' ? Number(el.value) : el.value;
}

export function resetForm() {
  Object.assign(form, { total: 20, current: 1, startedOn: todayStr(), interval: 10, wearGoal: 22, changeTime: '20:00', step: 0 });
}
