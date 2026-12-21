import { addDays, todayStr, parseDate, at } from './dates.js';
import { currentOut, takeOut, day } from './wear.js';

const hour = 3600000;
export const presets = { coffee:15, lunch:30, dinner:45, brush:5 };
export function minutes(s, key) {
  const value = Number(s.breaks?.[key] ?? (key === 'dinner' ? s.eatMinutes : undefined));
  return Number.isInteger(value) && value >= 1 && value <= 180 ? value : presets[key];
}

export function remaining(st, now = Date.now()) {
  const date = todayStr(new Date(now));
  const stats = day(st,date,now);
  const total = Math.max(0,(24 - st.settings.wearGoal)*hour);
  return {total, left:Math.max(0,total-(stats?.out||0))};
}

export function startBreak(st, key, now = Date.now(), customMinutes) {
  if (key !== 'custom' && !Object.hasOwn(presets,key)) return st;
  const duration = key === 'custom' ? customMinutes : minutes(st.settings,key);
  if (!Number.isInteger(duration) || duration < 1 || duration > 1440) return st;
  const next = takeOut(st,now);
  const finish = now + duration*60000;
  const date = todayStr(new Date(now));
  const evening = at(date,st.settings.cleanTimes[1] || '21:30').getTime();
  const night = key === 'brush' && (now >= Math.min(evening,at(date,'17:00').getTime()) || new Date(now).getHours()<4);
  return {...next, eatingUntil:finish, routine:{key, night, start:currentOut(next).s, finish}};
}

export function activeBreak(st) {
  const o = currentOut(st);
  return o && st.routine?.start === o.s ? st.routine : null;
}

// Senaste avslutade söndag, räknat i lokal kalendertid.
export function report(st, now = Date.now()) {
  const date = new Date(now);
  const end = addDays(todayStr(date),-date.getDay());
  const week = offset => {
    const start = addDays(end,offset-7);
    const stop = addDays(end,offset);
    const stats = Array.from({length:7},(_,i)=>day(st,addDays(start,i),now)).filter(d=>d&&!d.partial);
    const a = Math.max(parseDate(start).getTime(),st.wearSince||0), b = parseDate(stop).getTime();
    const longest = st.out.reduce((best,o)=>Math.max(best,Math.min(o.e??now,b)-Math.max(o.s,a)),0);
    return {start, last:addDays(stop,-1),longest,count:stats.length,met:stats.filter(d=>d.worn>=st.settings.wearGoal*hour).length,
      avg:stats.length?stats.reduce((n,d)=>n+d.worn,0)/stats.length:null};
  };
  return [week(0),week(-7)];
}

export function milestone(before,after) {
  return [100,75,50,25].find(n=>before*100<n && after*100>=n);
}

// Use the actual local midnight on days with a clock change.
export function returnBy(st, now = Date.now()) {
  const date = todayStr(new Date(now));
  const worn = day(st,date,now)?.worn ?? 0;
  const midnight = parseDate(addDays(date,1)).getTime();
  const limit = midnight - Math.max(0,st.settings.wearGoal*hour-worn);
  return limit > now ? limit : null;
}
