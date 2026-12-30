import { supplyStatus } from './supply.js';
import { activeBreak, breakDeadline, breakFollowups } from './routine.js';
// Påminnelser synkas med stabila ID:n. iOS tillåter högst 64 väntande.

import { schedule } from './schedule.js';
import { addDays, at, todayStr, fmtDay } from './dates.js';
import { visitTime } from './calendar.js';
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
  const add = (kind, when, title, body, tab = 'idag', options = {}) => {
    if (when > now) items.push({ kind, at: when, title, body, tab, ...options });
  };

  if (state.retainer) {
    if (r.retainer) {
      const time = state.retainer.time;
      const first = at(today, time) > now ? today : addDays(today, 1);
      add('retainer', at(first, time), t('Retainer i natt'), t('Sätt i din retainer innan du somnar.'), 'idag', { repeats: 'daily' });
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
        add('out', when, title, body, 'idag', { slot: i });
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
      s.cleanTimes.slice(0, 2).forEach((time, slot) => {
        if (slot === 1 && time === s.cleanTimes[0]) return;
        const overlaps = day => priorityTimes.some(when => Math.abs(at(day, time) - when) <= CLEAN_GAP);
        const first = at(today, time) > now ? today : addDays(today, 1);
        const title = slot === 0 ? t('God morgon! Borsta tänderna och rengör skenan') : t('Borsta tänderna och rengör skenan inför natten');
        const body = t('Borsta skenan mjukt med kallt eller ljummet vatten. Inte varmt, då kan den slå sig.');
        if (!priorityTimes.some(when => when > now && overlaps(todayStr(when)))) {
          add('clean', at(first, time), title, body, 'idag', { slot, repeats: 'daily' });
          return;
        }
        for (let i = 0; i < 10; i++) {
          const day = addDays(first, i);
          if (!overlaps(day)) add('clean', at(day, time), title, body, 'idag', { slot });
        }
      });
    }
  }

  // Tandläkarbesök: dagen innan, med en valfri notis två timmar innan.
  if (r.appointments) {
    for (const a of state.appointments) {
      const when = visitTime(a);
      const what = a.title || t('Tandläkarbesök');
      const absolute = Number.isFinite(a.eveTimestamp);
      const evening = absolute ? new Date(a.eveTimestamp) : at(addDays(a.date, -1), '18:00');
      add('appointment', evening, t`Imorgon: ${what}`, (a.time?a.time+' · ':'')+(getLang()==='sv'?'Se dina frågor och din bärtid inför besöket.':'Review questions and wear time for your visit.'), 'visit:'+a.id, { absolute });
      if (r.appointmentSoon && a.time) add('appointment', new Date(when - 2 * 3600000), what, t`Kl ${a.time}. Ta med dina skenor.`, 'visit:'+a.id, { slot: 1, absolute: true });
    }
  }

  if (s.weeklyReport && !state.retainer) {
    for (let d=0; d<14; d++) {
      const when = at(addDays(today,d),'19:00');
      if (when.getDay() === 0) add('weekly',when,t('Din veckorapport'),t('Se din bärtid och dina pauser från de senaste sju hela dagarna.'),'weekly', { repeats: 'weekly' });
      if (when.getDay() === 0 && when > now) break;
    }
  }
  // Reservera plats för pausen, även med många andra väntande notiser.
  const breaks = items.filter(n => n.kind === 'out');
  const upcoming = items.filter(n => n.kind !== 'out').sort((a, b) => a.at - b.at);
  const selected = [...breaks, ...upcoming.slice(0, MAX - breaks.length)].sort((a, b) => a.at - b.at);
  const ids = new Set();
  return selected.map(it => {
    const day = todayStr(it.at);
    let id;
    if (it.kind === 'out') id = 9001 + it.slot;
    else if (it.kind === 'clean') {
      const bucket = it.repeats ? 29 : Math.floor(Date.parse(day) / 86400000) % 29;
      id = CLEAN_ID_OFFSET + 1 + bucket * 2 + it.slot;
    } else {
      const key = [it.kind, it.tab, it.slot, it.repeats ? '' : day].join(':');
      let hash = 0;
      for (const char of key) hash = Math.imul(hash, 31) + char.charCodeAt(0) | 0;
      id = 10000 + (hash >>> 0) % 2000000000;
      while (ids.has(id)) id++;
    }
    ids.add(id);
    return { ...it, id };
  });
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
function notificationSchedule({ kind, at, repeats, absolute }) {
  if (kind === 'out' || absolute) return { at, allowWhileIdle: true };
  return { on: {
    ...(!repeats ? { year: at.getFullYear(), month: at.getMonth() + 1, day: at.getDate() } : {}),
    ...(repeats === 'weekly' ? { weekday: at.getDay() + 1 } : {}),
    hour: at.getHours(), minute: at.getMinutes(), second: at.getSeconds(),
  } };
}

let writing;
let queued;
let status = 'unknown';
export const reminderStatus = () => status;

export function reschedule(state) {
  const LN = plugin('LocalNotifications');
  if (!LN) return Promise.resolve();
  queued = state;
  if (writing) return writing;
  writing = (async () => {
    do {
      const current = queued;
      queued = null;
      await syncReminders(LN, current);
    } while (queued);
  })().finally(() => { writing = null; });
  return writing;
}

async function syncReminders(LN, state) {
  try {
    if ((await LN.checkPermissions()).display !== 'granted') {
      status = 'denied';
      return;
    }
    const pending = await LN.getPending();
    const notifications = plan(state).map(n => ({
      id: n.id,
      title: n.title,
      body: n.body,
      schedule: notificationSchedule(n),
      repeat: !!n.repeats,
      ...(n.kind === 'out' || n.absolute ? { timestamp: +n.at } : {}),
      extra: { tab: n.tab },
    }));
    const ids = new Set(notifications.map(n => n.id));
    const obsolete = pending.notifications.filter(n => !ids.has(n.id)).map(n => ({ id: n.id }));
    if (notifications.length) {
      const native = plugin('WidgetData');
      if (native?.scheduleReminders) {
        await native.scheduleReminders({ notifications });
      } else {
        await LN.schedule({ notifications });
      }
    }
    if (obsolete.length) await LN.cancel({ notifications: obsolete });
    status = 'synced';
  } catch (error) {
    status = 'failed';
    console.error('Påminnelser', error);
  }
}

export function onTap(handler) {
  const LN = plugin('LocalNotifications');
  LN?.addListener('localNotificationActionPerformed', (e) => handler(e.notification?.extra?.tab || 'idag'));
}
