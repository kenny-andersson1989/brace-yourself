import { supplyStatus } from './supply.js';
import { activeBreak, breakDeadline, breakFollowups } from './routine.js';
// Påminnelser schemaläggs i telefonen. Varje gång något ändras tas alla bort och läggs in på nytt,
// så att de alltid följer det aktuella schemat. iOS tillåter högst 64 väntande, så vi håller oss under.

import { schedule } from './schedule.js';
import { addDays, at, todayStr, fmtDay } from './dates.js';
import { plugin } from './native.js';
import { t, tr, getLang } from './i18n.js';

const MAX = 60;
const MINUTE = 60000;
// WearShared.swift uses the same range to avoid overlapping hygiene and pause alerts.
const CLEAN_ID_OFFSET = 100;
const CLEAN_GAP = 10 * MINUTE;

// Ren funktion: vilka påminnelser som ska finnas, från och med nu. kind används för att gruppera i listan.
export function plan(state, now = new Date()) {
  if (!state.setupDone || state.settings.deferNotifications) return [];
  const s = state.settings;
  const r = s.remind;
  const today = todayStr(now);
  const sched = schedule(state, today);
  const items = [];
  const add = (kind, when, title, body, tab = 'idag') => {
    if (when > now) items.push({ kind, at: when, title, body, tab });
  };

  if (state.retainer) {
    if (r.retainer) {
      for (let i = 0; i < 14; i++) {
        add('retainer', at(addDays(today, i), state.retainer.time), t('Retainer i natt'), t('Sätt i din retainer innan du somnar.'));
      }
    }
  } else if (sched) {
    const priorityTimes = [];
    const finish = breakDeadline(state);
    if (finish != null) {
      const { count, minutes } = breakFollowups(s);
      const night = activeBreak(state)?.night;
      for (let i = 0; i <= count; i++) {
        const when = new Date(finish + i * minutes * MINUTE);
        priorityTimes.push(when);
        const title = i > 0 ? t('Skenan är fortfarande ute') :
          night ? t('Rengör skenorna inför natten') : t('Pausen är slut');
        const body = i === 0 && night ? t('Pausen är slut') + '. ' + t('Sätt i skenan igen.') : t('Sätt i skenan igen.');
        add('out', when, title, body);
      }
    }

    if (r.change && !sched.paused) {
      // Utgå från det planerade datumet så att ett missat byte inte skapar nya notiser dagligen.
      const day = sched.current.plannedEnd;
      if (sched.next) {
        const idx = sched.next.idx;
        const evening = s.changeReminder === 'eveningBefore';
        const when = evening ? at(addDays(day, -1), '19:00') : at(day, s.changeTime);
        priorityTimes.push(when);
        if (evening) {
          add('change', when, t`Imorgon byter du till skena ${idx + 1}`,
            t`Bytet är ${fmtDay(day)}. Ha nästa skena redo.`);
        } else {
          add('change', when, t`Dags att byta till skena ${idx + 1}`,
            tr('Ta ett foto framifrån för att följa dina framsteg.', 'Take a front photo to track your progress.'), 'change:'+idx);
        }
      } else {
        const when = at(day, s.changeTime);
        priorityTimes.push(when);
        add('change', when, t('Sista skenan är klar'), t('Grattis! Prata med din tandläkare om nästa steg.'));
      }
    }

    if (r.chewies && !sched.paused && !sched.finished) {
      const { idx, start, plannedEnd } = sched.current;
      const started = Math.max(...state.changes.filter(c => c.idx === idx && c.date === start).map(c => c.at));
      const times = [...s.chewieTimes].sort();
      for (let d = 0; d < Math.min(7, s.chewieDays); d++) {
        const day = addDays(start, d);
        if (day >= plannedEnd) break;
        const when = times.map(tm => at(day, tm)).find(time => +time > started);
        if (when) add('chewies', when, t('Tuggkuddar'), t('Tugga några minuter så att den nya skenan sätter sig ordentligt.'));
      }
    }

    // Remind from the received supply, never infer stock from the full plan.
    const supply=supplyStatus(state,sched);
    if (r.reorder && supply && supply.last<sched.total && !sched.paused && !sched.finished) {
      const threshold=Math.max(1,Number(s.reorderAt)||2);
      const it=sched.list[Math.max(sched.curIdx,supply.last-1-threshold)];
      if(it?.start){
        let when=at(it.start,'10:00');
        // If stock is entered late, schedule one reminder after that update.
        const updated=state.supply.updatedAt;
        if(Number.isFinite(updated)&&+when<=updated){
          const day=todayStr(new Date(updated));
          when=at(day,'10:00');
          if(+when<=updated)when=at(addDays(day,1),'10:00');
        }
        const left=Math.max(0,supply.last-it.idx-1);
        add('reorder',when,tr('Kontakta tandläkaren om fler skenor','Contact your dentist for more aligners'),
          tr('Kommande skenor kvar hemma: ','Upcoming aligners left at home: ')+left+tr('. Uppdatera Min resa när du får fler.','. Update My journey when you receive more.'),'logg');
      }
    }

    // Tänder och skena morgon och kväll.
    if (r.clean) {
      for (let i = 0; i < 10; i++) {
        s.cleanTimes.slice(0, 2).forEach((tm, j) => {
          const scheduled = at(addDays(today,i),tm);
          if ((j === 1 && tm === s.cleanTimes[0]) ||
            priorityTimes.some(when => Math.abs(scheduled - when) <= CLEAN_GAP)) return;
          add('clean', scheduled,
            j === 0 ? t('God morgon! Borsta tänderna och rengör skenan') : t('Borsta tänderna och rengör skenan inför natten'),
            t('Borsta skenan mjukt med kallt eller ljummet vatten. Inte varmt, då kan den slå sig.'));
        });
      }
    }
  }

  // Tandläkarbesök: dagen innan, med en valfri notis två timmar innan.
  if (r.appointments) {
    for (const a of state.appointments) {
      const when = at(a.date, a.time || '09:00');
      const what = a.title || t('Tandläkarbesök');
      add('appointment', at(addDays(a.date, -1), '18:00'), t`Imorgon: ${what}`, (a.time?a.time+' · ':'')+(getLang()==='sv'?'Se dina frågor och din bärtid inför besöket.':'Review questions and wear time for your visit.'), 'visit:'+a.id);
      if (r.appointmentSoon && a.time) add('appointment', new Date(when - 2 * 3600000), what, t`Kl ${a.time}. Ta med dina skenor.`, 'schema');
    }
  }

  if (s.weeklyReport && !state.retainer) {
    for (let d=0; d<14; d++) {
      const when = at(addDays(today,d),'19:00');
      if (when.getDay() === 0) add('weekly',when,t('Din veckorapport'),t('Se din bärtid och dina pauser från de senaste sju hela dagarna.'),'weekly');
    }
  }
  // Reservera plats för pausen, även med många andra väntande notiser.
  const breaks = items.filter(n => n.kind === 'out');
  const upcoming = items.filter(n => n.kind !== 'out').sort((a, b) => a.at - b.at);
  const selected = [...breaks, ...upcoming.slice(0, MAX - breaks.length)].sort((a, b) => a.at - b.at);
  return selected.map((it, i) => ({ ...it, id: i + 1 }));
}

export async function permission() {
  const LN = plugin('LocalNotifications');
  if (!LN) return 'unsupported';
  const p = await LN.checkPermissions();
  return p.display;
}

export async function requestPermission() {
  const LN = plugin('LocalNotifications');
  if (!LN) return 'unsupported';
  const p = await LN.requestPermissions();
  return p.display;
}

// En paus mäts i förfluten tid. För klockslag använder iOS lokal kalendertid
// även när appen är stängd. Hela datumet begränsar matchningen till den dagen.
function notificationSchedule({ kind, at }) {
  if (kind === 'out') return { at, allowWhileIdle: true };
  return { on: {
    year: at.getFullYear(), month: at.getMonth() + 1, day: at.getDate(),
    hour: at.getHours(), minute: at.getMinutes(), second: at.getSeconds(),
  } };
}

let running = null;
let queued = null;

export async function reschedule(state) {
  const LN = plugin('LocalNotifications');
  if (!LN) return;
  if (running) { queued = state; return running; }
  running = (async () => {
    try {
      if ((await LN.checkPermissions()).display !== 'granted') return;
      const pending = await LN.getPending();
      if (pending.notifications.length) {
        await LN.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
      }
      const list = plan(state);
      if (list.length) {
        await LN.schedule({
          notifications: list.map((n) => ({
            // WearShared.swift cancels IDs 9001–9060 on a return outside the app.
            id: n.kind === 'out' ? 9000 + n.id : n.kind === 'clean' ? CLEAN_ID_OFFSET + n.id : n.id,
            title: n.title,
            body: n.body,
            schedule: notificationSchedule(n),
            extra: { tab: n.tab },
          })),
        });
      }
    } catch (e) {
      console.error('Påminnelser', e);
    }
  })();
  await running;
  running = null;
  if (queued) { const latest = queued; queued = null; return reschedule(latest); }
}

export function onTap(handler) {
  const LN = plugin('LocalNotifications');
  LN?.addListener('localNotificationActionPerformed', (e) => handler(e.notification?.extra?.tab || 'idag'));
}
