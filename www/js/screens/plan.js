// Schema: nuvarande skena med åtgärder, besök, alla skenor med datum och behandlingens omgångar.

import { ctx, set, register } from '../core.js';
import { esc, icon, openSheet, closeSheet, toast, confirmSheet } from '../ui.js';
import { todayStr, fmtShort, fmtDay, fmtFull, relDays, diffDays } from '../dates.js';
import { changeTo } from '../schedule.js';
import { addPhase, uid } from '../store.js';
import { haptic } from '../native.js';
import { t, tn } from '../i18n.js';

// Den första omgången heter Behandling i sparad data; den visas på valt språk.
export const phaseLabel = (name) => (name === 'Behandling' ? t('Behandling') : name);

export function render() {
  const st = ctx.state;
  const s = ctx.sched;
  if (!s) return '';
  const today = todayStr();
  const appts = [...st.appointments].sort((a, b) => (a.date + (a.time || '') < b.date + (b.time || '') ? -1 : 1));
  const upcomingAppts = appts.filter((a) => a.date >= today);

  let lastPhase = null;
  const row = (it) => {
    const head = it.phaseId !== lastPhase && st.phases.length > 1
      ? `<div class="label" style="padding:16px 0 4px">${esc(phaseLabel(it.phaseName))}</div>` : '';
    lastPhase = it.phaseId;
    let when = '';
    if (it.status === 'done') when = it.start && it.end ? `${fmtShort(it.start)} – ${fmtShort(it.end)}` : t('Klar');
    if (it.status === 'current') when = `${fmtShort(it.start)} – ${fmtShort(it.end)}`;
    if (it.status === 'upcoming') when = `${fmtShort(it.start)} – ${fmtShort(it.end)}`;
    const extra = st.extra[it.idx] ? ` <span class="chip grey">${st.extra[it.idx] > 0 ? '+' : ''}${st.extra[it.idx]} ${t('d')}</span>` : '';
    // Besök som infaller medan skenan används visas på samma rad.
    const visits = it.start ? appts.filter((a) => a.date >= it.start && (!it.end || a.date < it.end)) : [];
    const visit = visits.map((a) => `<div class="small" style="color:var(--accent)">${icon('calendar', 13)} ${esc(a.title || t('Tandläkarbesök'))} ${esc(fmtShort(a.date))}</div>`).join('');
    const right = it.status === 'current'
      ? `<span class="chip">${t`Dag ${Math.min(s.dayOf, s.curLength)} av ${s.curLength}`}</span>`
      : it.status === 'upcoming' && it.idx === s.curIdx + 1
        ? `<span class="chip grey">${relDays(diffDays(today, it.start))}</span>`
        : '';
    return `${head}<div class="aligner ${it.status}" ${it.status === 'current' ? 'id="current-aligner"' : ''}>
      <span class="n">${it.idx + 1}</span>
      <div style="flex:1;min-width:0"><div class="title" style="font-size:14px">${t`Skena ${it.idx + 1}`}${extra}</div><div class="small muted num">${when}</div>${visit}</div>
      ${right}</div>`;
  };
  // Klara skenor fälls ihop, så att nuvarande och kommande syns direkt.
  const done = s.list.filter((it) => it.status === 'done');
  const rest = s.list.filter((it) => it.status !== 'done');
  const rows = (done.length
    ? `<details><summary class="small muted" style="cursor:pointer;padding:10px 0">${t`Visa ${tn(done.length, 'klar skena', 'klara skenor')}`}</summary>${done.map(row).join('')}</details>`
    : '') + rest.map(row).join('');

  const left = s.total - s.curIdx - 1;
  return `
    <header class="between"><h1 class="h2">${t('Schema')}</h1></header>

    <section class="card">
      <div class="between" style="align-items:flex-start">
        <div><div class="label">${t('Nu')}</div><div class="big num">${t`Skena ${s.curIdx + 1}`}<span class="muted" style="font-weight:300"> / ${s.total}</span></div></div>
        <div style="text-align:right"><div class="label">${s.next ? t('Nästa byte') : t('Sista skenan klar')}</div>
          <div class="title">${esc(s.next ? fmtDay(s.current.end) : fmtDay(s.current.plannedEnd))}</div></div></div>
      <div class="bar"><div style="width:${(s.progress * 100).toFixed(1)}%"></div></div>
      <div class="small muted">${t`${Math.round(s.progress * 100)} % klart.`} ${left ? t`${tn(left, 'skena', 'skenor')} kvar efter den här, klar ${esc(fmtFull(s.finishDate))}.` : t('Det här är sista skenan.')}</div>
      <div class="grid2">
        ${s.next ? `<button class="btn small" data-act="change-now">${t('Byt nu')}</button>` : ''}
        <button class="btn ghost small" data-act="keep">${t('Behåll längre')}</button>
        <button class="btn ghost small" data-act="lost">${t('Tappad eller trasig')}</button>
        <button class="btn ghost small" data-act="jump">${t('Hoppa till skena')}</button>
      </div>
    </section>

    <section class="card">
      <div class="between"><span class="title">${t('Tandläkarbesök')}</span><button class="btn teal small" data-act="appt-new">${icon('plus', 16)} ${t('Lägg till')}</button></div>
      ${upcomingAppts.length ? `<div class="list">${upcomingAppts.map(apptRow).join('')}</div>` : `<p class="small muted">${t('Inga inbokade besök. Lägg till kontroller hos tandläkaren så påminner appen dagen innan.')}</p>`}
      ${appts.length > upcomingAppts.length ? `<details><summary class="small muted" style="cursor:pointer">${t`Tidigare besök (${appts.length - upcomingAppts.length})`}</summary><div class="list">${appts.filter((a) => a.date < today).reverse().map(apptRow).join('')}</div></details>` : ''}
    </section>

    <section class="card" style="gap:0">
      <span class="title" style="padding-bottom:4px">${t('Alla skenor')}</span>
      ${rows}
    </section>

    <section class="card">
      <span class="title">${t('Behandling')}</span>
      <div class="list">
        ${st.phases.map((p, i) => `<button class="item" data-act="phase-edit" data-i="${i}"><span class="badge">${icon('tooth', 18)}</span>
          <span style="flex:1"><span class="title" style="display:block;font-size:14px">${esc(phaseLabel(p.name))}</span><span class="small muted">${t`${tn(p.count, 'skena', 'skenor')}, ${tn(p.interval, 'dag', 'dagar')} per skena`}</span></span>${icon('chevron', 18)}</button>`).join('')}
      </div>
      <p class="small muted">${t('Har tandläkaren gett dig en extra omgång skenor (refinement), lägg till den här så fortsätter schemat. När du är klar med skenorna kan du starta retainerfasen.')}</p>
      <button class="btn ghost block" data-act="phase-new">${icon('plus', 18)} ${t('Lägg till extra omgång')}</button>
      ${!st.retainer ? `<button class="btn ghost block" data-act="start-retainer">${icon('moon', 18)} ${t('Starta retainerfasen')}</button>` : ''}
    </section>`;
}

const apptRow = (a) => `<button class="item" data-act="appt-edit" data-id="${a.id}">
  <span class="badge">${icon('calendar', 18)}</span>
  <span style="flex:1;min-width:0"><span class="title" style="display:block;font-size:14px">${esc(a.title || t('Tandläkarbesök'))}</span>
  <span class="small muted">${esc(fmtDay(a.date))}${a.time ? ' ' + t('kl') + ' ' + esc(a.time) : ''}${a.note ? ' · ' + esc(a.note) : ''}</span></span>
  ${icon('chevron', 18)}</button>`;

function apptSheet(a = {}) {
  openSheet(`
    <h2 class="h2">${a.id ? t('Ändra tandläkarbesök') : t('Nytt tandläkarbesök')}</h2>
    <div class="field"><label for="a-title">${t('Vad')}</label><input class="input" id="a-title" value="${esc(a.title || t('Kontroll hos tandläkaren'))}"></div>
    <div class="grid2">
      <div class="field"><label for="a-date">${t('Datum')}</label><input class="input" type="date" id="a-date" value="${a.date || todayStr()}"></div>
      <div class="field"><label for="a-time">${t('Tid')}</label><input class="input" type="time" id="a-time" value="${a.time || '09:00'}"></div>
    </div>
    <div class="field"><label for="a-note">${t('Anteckning')}</label><input class="input" id="a-note" value="${esc(a.note || '')}" placeholder="${t('T.ex. hämta nya skenor')}"></div>
    <button class="btn block" data-act="appt-save" data-id="${a.id || ''}">${t('Spara')}</button>
    ${a.id ? `<button class="btn danger block" data-act="appt-delete" data-id="${a.id}">${t('Ta bort')}</button>` : ''}`, { label: t('Tandläkarbesök') });
}

register({
  'phase-edit': ({ i }) => {
    const p = ctx.state.phases[Number(i)];
    openSheet(`
      <h2 class="h2">${esc(phaseLabel(p.name))}</h2>
      <div class="field"><label for="pe-name">${t('Namn')}</label><input class="input" id="pe-name" value="${esc(phaseLabel(p.name))}"></div>
      <div class="grid2">
        <div class="field"><label for="pe-count">${t('Antal skenor')}</label><input class="input num" type="number" id="pe-count" min="1" value="${p.count}"></div>
        <div class="field"><label for="pe-int">${t('Dagar per skena')}</label><input class="input num" type="number" id="pe-int" min="1" value="${p.interval}"></div>
      </div>
      <p class="small muted">${t('Ändrar du dagar per skena räknas alla kommande byten om. Skenor du redan använt påverkas inte.')}</p>
      <button class="btn block" data-act="phase-update" data-i="${i}">${t('Spara')}</button>
      ${ctx.state.phases.length > 1 && Number(i) > 0 ? `<button class="btn danger block" data-act="phase-remove" data-i="${i}">${t('Ta bort omgången')}</button>` : ''}`, { label: phaseLabel(p.name) });
  },
  'phase-update': ({ i }) => {
    const name = document.getElementById('pe-name').value.trim();
    const count = Number(document.getElementById('pe-count').value);
    const interval = Number(document.getElementById('pe-int').value);
    if (!(count >= 1 && interval >= 1)) { toast(t('Kontrollera siffrorna')); return; }
    const before = ctx.state.phases.slice(0, Number(i)).reduce((n, p) => n + p.count, 0);
    const curIdx = ctx.sched?.curIdx ?? 0;
    if (before + count <= curIdx) { toast(t`Du använder redan skena ${curIdx + 1}`); return; }
    set((st) => ({ ...st, phases: st.phases.map((p, j) => (j === Number(i) ? { ...p, name: name === t('Behandling') ? p.name : name || p.name, count, interval } : p)) }));
    closeSheet();
    toast(t('Sparat'));
  },
  'phase-remove': async ({ i }) => {
    closeSheet();
    const before = ctx.state.phases.slice(0, Number(i)).reduce((n, p) => n + p.count, 0);
    if ((ctx.sched?.curIdx ?? 0) >= before) { toast(t('Du använder redan en skena i den här omgången')); return; }
    if (!(await confirmSheet({ title: t('Ta bort omgången?'), ok: t('Ta bort'), danger: true }))) return;
    set((st) => ({ ...st, phases: st.phases.filter((_, j) => j !== Number(i)) }));
  },
  'appt-new': () => apptSheet(),
  'appt-edit': ({ id }) => apptSheet(ctx.state.appointments.find((a) => a.id === id)),
  'appt-save': ({ id }) => {
    const v = (k) => document.getElementById(k).value.trim();
    if (!v('a-date')) { toast(t('Välj ett datum')); return; }
    const a = { id: id || uid(), title: v('a-title'), date: v('a-date'), time: v('a-time'), note: v('a-note') };
    set((st) => ({ ...st, appointments: [...st.appointments.filter((x) => x.id !== a.id), a] }));
    closeSheet();
    toast(t('Besöket är sparat'));
  },
  'appt-delete': async ({ id }) => {
    closeSheet();
    if (await confirmSheet({ title: t('Ta bort besöket?'), ok: t('Ta bort'), danger: true })) {
      set((st) => ({ ...st, appointments: st.appointments.filter((x) => x.id !== id) }));
    }
  },
  lost: () => {
    const s = ctx.sched;
    const cur = s.curIdx + 1;
    openSheet(`
      <h2 class="h2">${t('Tappad eller trasig skena')}</h2>
      <p class="soft">${t('Kontakta din tandläkare. Det vanliga rådet är att gå tillbaka till förra skenan, eller gå vidare till nästa om du nästan var klar med den här.')}</p>
      ${cur > 1 ? `<button class="btn block" data-act="lost-go" data-idx="${s.curIdx - 1}">${t`Gå tillbaka till skena ${cur - 1}`}</button>` : ''}
      ${s.next ? `<button class="btn ghost block" data-act="lost-go" data-idx="${s.curIdx + 1}">${t`Gå vidare till skena ${cur + 1}`}</button>` : ''}
      <p class="small muted">${t('Schemat räknas om från idag.')}</p>`, { label: t('Tappad eller trasig skena') });
  },
  'lost-go': ({ idx }) => {
    const i = Number(idx);
    set(changeTo(ctx.state, i, todayStr(), 'Tappad eller trasig skena'));
    closeSheet();
    haptic('MEDIUM');
    toast(t`Du använder nu skena ${i + 1}`);
  },
  jump: () => {
    const s = ctx.sched;
    openSheet(`
      <h2 class="h2">${t('Hoppa till skena')}</h2>
      <p class="soft">${t('Om tandläkaren har sagt att du ska byta till en annan skena, eller om du skrev fel när du började.')}</p>
      <div class="grid2">
        <div class="field"><label for="j-n">${t('Skena')}</label><input class="input num" type="number" id="j-n" min="1" max="${s.total}" value="${s.curIdx + 1}"></div>
        <div class="field"><label for="j-d">${t('Började')}</label><input class="input" type="date" id="j-d" value="${todayStr()}" max="${todayStr()}"></div>
      </div>
      <button class="btn block" data-act="jump-save">${t('Spara')}</button>`, { label: t('Hoppa till skena') });
  },
  'jump-save': () => {
    const n = Number(document.getElementById('j-n').value);
    const d = document.getElementById('j-d').value;
    const total = ctx.sched.total;
    if (!(n >= 1 && n <= total) || !d) { toast(t`Välj en skena mellan 1 och ${total}`); return; }
    set(changeTo(ctx.state, n - 1, d, 'Ändrad för hand'));
    closeSheet();
    toast(t`Skena ${n} från ${fmtShort(d)}`);
  },
  'phase-new': () => {
    const n = ctx.state.phases.length + 1;
    const iv = ctx.state.phases[ctx.state.phases.length - 1]?.interval || 7;
    openSheet(`
      <h2 class="h2">${t('Extra omgång')}</h2>
      <div class="field"><label for="p-name">${t('Namn')}</label><input class="input" id="p-name" value="${t`Omgång ${n}`}"></div>
      <div class="grid2">
        <div class="field"><label for="p-count">${t('Antal skenor')}</label><input class="input num" type="number" id="p-count" min="1" value="10"></div>
        <div class="field"><label for="p-int">${t('Dagar per skena')}</label><input class="input num" type="number" id="p-int" min="1" value="${iv}"></div>
      </div>
      <p class="small muted">${t('Skenorna läggs efter de du redan har. Numreringen fortsätter i schemat.')}</p>
      <button class="btn block" data-act="phase-save">${t('Lägg till')}</button>`, { label: t('Extra omgång') });
  },
  'phase-save': () => {
    const name = document.getElementById('p-name').value.trim() || t('Extra omgång');
    const count = Number(document.getElementById('p-count').value);
    const interval = Number(document.getElementById('p-int').value);
    if (!(count >= 1 && interval >= 1)) { toast(t('Kontrollera siffrorna')); return; }
    set(addPhase(ctx.state, { name, count, interval }));
    closeSheet();
    toast(t`${tn(count, 'skena', 'skenor')} tillagda`);
  },
});
