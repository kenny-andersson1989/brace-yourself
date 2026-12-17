// Påminnelser schemaläggs i telefonen. Varje gång något ändras tas alla bort och läggs in på nytt,
// så att de alltid följer det aktuella schemat. iOS tillåter högst 64 väntande, så vi håller oss under.

import { schedule } from './schedule.js';
import { addDays, at, todayStr, fmtDay } from './dates.js';
import { currentOut } from './wear.js';
import { plugin } from './native.js';

const MAX = 60;

// Ren funktion: vilka påminnelser som ska finnas, från och med nu.
export function plan(state, now = new Date()) {
  if (!state.setupDone) return [];
  const s = state.settings;
  const r = s.remind;
  const today = todayStr(now);
  const sched = schedule(state, today);
  const items = [];
  const add = (when, title, body, tab = 'idag') => {
    if (when > now) items.push({ at: when, title, body, tab });
  };

  if (state.retainer) {
    if (r.retainer) {
      for (let i = 0; i < 14; i++) {
        add(at(addDays(today, i), state.retainer.time), 'Retainer i natt', 'Sätt i din retainer innan du somnar.');
      }
    }
  } else if (sched) {
    // Skenan har varit ute för länge.
    const o = currentOut(state);
    if (o && r.outTooLong) {
      add(new Date(o.s + s.outMinutes * 60000), `Skenan har varit ute i ${s.outMinutes} min`,
        'Borsta tänderna, skölj skenan och sätt i den igen.');
      add(new Date(o.s + s.outMinutes * 2 * 60000), `Skenan har varit ute i ${s.outMinutes * 2} min`,
        'Glöm inte att sätta i skenan. Bärtiden påverkar hur bra behandlingen går.');
    }

    // Byten: nästa två.
    if (r.change) {
      const upcoming = sched.list.filter((it) => it.status === 'upcoming').slice(0, 2);
      upcoming.forEach((it, i) => {
        const day = it.start;
        add(at(addDays(day, -1), '19:00'), `Imorgon byter du till skena ${it.idx + 1}`,
          `Bytet är ${fmtDay(day)}. Ha nästa skena redo.`);
        let when = at(day, s.changeTime);
        if (i === 0 && when <= now) when = at(addDays(today, 1), s.changeTime); // försenat byte: påminn igen imorgon
        add(when, i === 0 && sched.overdueDays ? `Bytet till skena ${it.idx + 1} väntar` : `Dags att byta till skena ${it.idx + 1}`,
          'Ta foton på tänderna först, så syns dina framsteg.', 'foton');
      });
      if (!sched.next && !sched.finished) {
        add(at(sched.current.plannedEnd, s.changeTime), 'Sista skenan är klar', 'Grattis! Prata med din tandläkare om nästa steg.');
      }
    }

    // Tuggkuddar de första dagarna med en ny skena (nuvarande och nästa).
    if (r.chewies) {
      const fresh = [sched.current, sched.next].filter(Boolean);
      for (const it of fresh) {
        for (let d = 0; d < s.chewieDays; d++) {
          for (const t of s.chewieTimes) {
            add(at(addDays(it.start, d), t), 'Tuggkuddar', 'Tugga några minuter så att den nya skenan sätter sig ordentligt.');
          }
        }
      }
    }

    // Rengöring morgon och kväll.
    if (r.clean) {
      for (let i = 0; i < 10; i++) {
        s.cleanTimes.forEach((t, j) => {
          add(at(addDays(today, i), t), j === 0 ? 'Rengör skenan' : 'Rengör skenan inför natten',
            'Borsta skenan mjukt med kallt eller ljummet vatten. Inte varmt, då kan den slå sig.');
        });
      }
    }
  }

  // Tandläkarbesök: dagen innan och två timmar innan.
  if (r.appointments) {
    for (const a of state.appointments) {
      const when = at(a.date, a.time || '09:00');
      add(at(addDays(a.date, -1), '18:00'), `Imorgon: ${a.title || 'tandläkarbesök'}`, a.time ? `Kl ${a.time}. Ta med dina skenor.` : 'Ta med dina skenor.', 'schema');
      if (a.time) add(new Date(when - 2 * 3600000), a.title || 'Tandläkarbesök', `Kl ${a.time}. Ta med dina skenor.`, 'schema');
    }
  }

  items.sort((a, b) => a.at - b.at);
  // Blir det för många behålls de närmaste. Resten läggs in nästa gång appen öppnas.
  return items.slice(0, MAX).map((it, i) => ({ ...it, id: i + 1 }));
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

let running = null;
let again = false;

export async function reschedule(state) {
  const LN = plugin('LocalNotifications');
  if (!LN) return;
  if (running) { again = true; return running; }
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
            id: n.id,
            title: n.title,
            body: n.body,
            schedule: { at: n.at, allowWhileIdle: true },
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
  if (again) { again = false; return reschedule(state); }
}

export function onTap(handler) {
  const LN = plugin('LocalNotifications');
  LN?.addListener('localNotificationActionPerformed', (e) => handler(e.notification?.extra?.tab || 'idag'));
}
