import { addDays, todayStr, parseDate } from './dates.js';
import { currentOut, takeOut, day } from './wear.js';

const hour = 3600000;
export const maxPause = 1440;
export const arcMinutes = n => (n-1)%60+1;
// Continue through twelve o'clock instead of jumping back to zero.
export function dialDelta(previous, current) {
  return (current - previous + 90) % 60 - 30;
}

export function preferredPause(settings) {
  const n = settings.pauseMinutes;
  return Number.isInteger(n) && n >= 1 && n <= maxPause ? n : 30;
}

export function remaining(st, now = Date.now()) {
  const date = todayStr(new Date(now));
  const stats = day(st,date,now);
  const span = +parseDate(addDays(date,1)) - +parseDate(date);
  const total = Math.max(0,span - st.settings.wearGoal*hour);
  return {total, left:Math.max(0,total-(stats?.out||0))};
}

export function startBreak(st, duration, now = Date.now()) {
  if (st.retainer || currentOut(st) || !Number.isInteger(duration) || duration < 1 || duration > maxPause) return st;
  const finish = now + duration*60000;
  return {...takeOut(st,now), settings:{...st.settings,pauseMinutes:duration},
    eatingUntil:finish, routine:{start:now,finish}};
}

export function forecast(st,finish,now=Date.now()) {
  const midnight=+parseDate(addDays(todayStr(new Date(now)),1));
  const balance=remaining(st,now).left-Math.max(0,Math.min(finish,midnight)-now);
  return {left:Math.max(0,balance),over:Math.max(0,-balance)};
}

// Räkna bara den återstående delen av pausen, även om den redan är igång.
export function projectedGoal(st,finish,now=Date.now()) {
  const date=todayStr(new Date(now));
  const midnight=+parseDate(addDays(date,1));
  const worn=day(st,date,now)?.worn ?? 0;
  const need=Math.max(0,st.settings.wearGoal*hour-worn);
  if (!need) return {reached:true};
  const at=Math.min(midnight,Math.max(now,finish))+need;
  return at>midnight ? {short:at-midnight} : {at};
}

export function extendBreak(st,now=Date.now()) {
  const o=currentOut(st);
  if(!o || st.retainer)return st;
  const active=activeBreak(st);
  const finish=Math.max(now,active?.finish||now)+300000;
  return {...st,eatingUntil:finish,routine:{start:o.s,...active,finish}};
}

export function activeBreak(st) {
  const o = currentOut(st);
  return o && st.routine?.start === o.s ? st.routine : null;
}

export function breakDeadline(st) {
  const out = currentOut(st);
  if (!out || st.retainer) return null;
  return activeBreak(st)?.finish ??
    (st.eatingUntil > out.s ? st.eatingUntil : out.s + preferredPause(st.settings) * 60000);
}

export function breakFollowups(settings) {
  const count = settings.remind.outTooLong ? (settings.pauseFollowups === 2 ? 2 : 1) : 0;
  const minutes = Number(settings.outMinutes) || 30;
  return { count, minutes: Math.max(15, Math.min(120, Math.round(minutes))) };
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
