import { test } from 'node:test';
import assert from 'node:assert/strict';
import { schedule, changeTo, keepLonger, keepUntil, editChangeDate, pause, resume, updatePhase } from '../www/js/schedule.js';
import { defaults, setup } from '../www/js/store.js';
import { calendarEvents } from '../www/js/device.js';
import { dayEvents } from '../www/js/calendar.js';
import { plan } from '../www/js/notify.js';
import { at, todayStr } from '../www/js/dates.js';

const base = () => setup(defaults(), { total: 32, interval: 7, current: 14, startedOn: '2026-12-13', wearGoal: 22, changeTime: '20:00' });

test('räknar fram nästa byte och resten av schemat', () => {
  const s = schedule(base(), '2026-12-17');
  assert.equal(s.current.n, 14);
  assert.equal(s.dayOf, 5);
  assert.equal(s.next.n, 15);
  assert.equal(s.next.start, '2026-12-20');
  assert.equal(s.daysToChange, 3);
  assert.equal(s.list[31].start, '2027-04-18');
  assert.equal(s.finishDate, '2027-04-25');
  assert.equal(s.changeDue, false);
});

test('behåll längre flyttar alla senare datum', () => {
  const st = keepLonger(base(), 13, 3);
  const s = schedule(st, '2026-12-17');
  assert.equal(s.next.start, '2026-12-23');
  assert.equal(s.finishDate, '2027-04-28');
});

test('behåll till ett datum', () => {
  const st0 = base();
  const st = keepUntil(st0, schedule(st0, '2026-12-17'), '2026-12-25');
  assert.equal(schedule(st, '2026-12-17').next.start, '2026-12-25');
});

test('ett försenat byte flyttar schemat till idag', () => {
  const s = schedule(base(), '2026-12-22');
  assert.equal(s.overdueDays, 2);
  assert.equal(s.changeDue, true);
  assert.equal(s.next.start, '2026-12-22');
  assert.equal(s.list[15].start, '2026-12-29');
});

test('byte görs och nästa skena blir aktuell', () => {
  const st = changeTo(base(), 14, '2026-12-21');
  const s = schedule(st, '2026-12-21');
  assert.equal(s.current.n, 15);
  assert.equal(s.list[13].end, '2026-12-21');
  assert.equal(s.list[13].status, 'done');
  assert.equal(s.next.start, '2026-12-28');
});

test('tappad skena: tillbaka till föregående', () => {
  const st = changeTo(base(), 12, '2026-12-17', 'Tappad');
  const s = schedule(st, '2026-12-17');
  assert.equal(s.current.n, 13);
  assert.equal(s.next.n, 14);
  assert.equal(s.next.start, '2026-12-24');
});

test('sista skenan: inget nästa byte', () => {
  const st = changeTo(base(), 31, '2026-12-17');
  const s = schedule(st, '2026-12-20');
  assert.equal(s.next, null);
  assert.equal(s.changeDue, false);
  assert.equal(s.daysToChange, 4);
});

test('skenor från före appen saknar datum', () => {
  const s = schedule(base(), '2026-12-17');
  assert.equal(s.list[0].start, null);
  assert.equal(s.list[0].end, null);
  assert.equal(s.list[12].status, 'done');
});

test('paus: schemat står still och flyttas när behandlingen fortsätter', async () => {
  const { pause, resume } = await import('../www/js/schedule.js');
  const { defaults, setup } = await import('../www/js/store.js');
  const { addDays: add } = await import('../www/js/dates.js');
  const st0 = setup(defaults(), { total: 10, interval: 10, current: 2, startedOn: '2026-03-01', wearGoal: 22, changeTime: '20:00' });
  const before = schedule(st0, '2026-03-03').next.start;
  const paused = pause(st0, '2026-03-03');
  const during = schedule(paused, '2026-03-08');
  assert.equal(during.next.start, add(before, 5));
  assert.equal(during.changeDue, false);
  const after = resume(paused, '2026-03-08');
  assert.equal(after.pause, null);
  assert.equal(schedule(after, '2026-03-08').next.start, add(before, 5));
});

test('sista bytet och sista periodens slut ligger ett intervall isär', () => {
  const state = setup(defaults(), { total:20, interval:10, current:5, startedOn:'2026-12-01', wearGoal:22, changeTime:'20:00' });
  const result = schedule(state, '2026-12-02');
  assert.equal(result.next.start,'2026-12-11');
  assert.equal(result.list[19].start,'2027-04-30');
  assert.equal(result.finishDate,'2027-05-10');
});

const switchPlan = () => setup(defaults(), { total: 14, interval: 7, current: 7, startedOn: '2026-12-23', wearGoal: 22, changeTime: '20:00' });
const DEC30 = '2026-12-30';

test('rättat faktiskt byte ersätter dubbletter och räknar bara om kommande datum när användaren väljer det', () => {
  const initial = switchPlan();
  const st = changeTo(changeTo(initial, 7, DEC30), 7, DEC30, 'Besöksanteckning');
  for (const [recalculate, next] of [[true,'2027-01-05'],[false,'2027-01-06']]) {
    const updated = editChangeDate(st, 7, 'actual', '2026-12-29', recalculate, DEC30);
    assert.deepEqual(updated.changes.filter(c => c.idx !== 7), initial.changes);
    assert.deepEqual(updated.changes.filter(c => c.idx === 7), [{ ...st.changes.at(-1), date:'2026-12-29' }]);
    const result = schedule(updated, DEC30);
    assert.equal(result.curIdx, 7);
    assert.equal(result.current.actualStart, '2026-12-29');
    assert.equal(result.next.start, next);
    assert.equal(dayEvents(updated, result, DEC30).change, null);
    assert.equal(dayEvents(updated, result, '2026-12-29').change, 7);
    const now = at(DEC30,'12:00');
    assert.equal(todayStr(plan(updated,now).find(n => n.kind === 'change').at), next);
    assert.equal(todayStr(new Date(calendarEvents(updated,+now).find(n => n.id === 'byte-8').start)), next);
  }
});

test('tidigt registrerat byte behåller planerat datum och kan behålla det ursprungliga schemat', () => {
  const st = switchPlan();
  assert.equal(schedule(st,'2026-12-29').next.plannedStart, DEC30);
  assert.equal(editChangeDate(st,7,'register',DEC30,true,'2026-12-29'), null);
  const updated = editChangeDate(st,7,'register','2026-12-29',false,'2026-12-29');
  const result = schedule(updated,'2026-12-29');
  assert.equal(result.current.plannedStart,DEC30);
  assert.equal(result.current.actualStart,'2026-12-29');
  assert.equal(result.next.start,'2027-01-06');
});

test('redigering av en framtida skena kan flytta resten eller behålla efterföljande datum', () => {
  const st = switchPlan();
  const no = editChangeDate(st,8,'planned','2027-01-08',false,DEC30);
  const yes = editChangeDate(st,8,'planned','2027-01-08',true,DEC30);
  assert.deepEqual(schedule(no,DEC30).list.slice(7,11).map(it=>it.start),
    [DEC30,'2027-01-08','2027-01-13','2027-01-20']);
  assert.deepEqual(schedule(yes,DEC30).list.slice(7,11).map(it=>it.start),
    [DEC30,'2027-01-08','2027-01-15','2027-01-22']);
  assert.equal(editChangeDate(st,8,'planned','2027-01-14',false,DEC30),null);
  assert.equal(editChangeDate(st,8,'planned','2027-01-14',true,DEC30)?.plannedDates[8],'2027-01-14');
});

test('planerade datum följer paus och behåll längre, även efter redigering', () => {
  const initial = editChangeDate(switchPlan(),7,'planned','2027-01-01',false,DEC30);
  const paused = pause(initial,DEC30);
  assert.equal(schedule(paused,'2027-01-02').next.start,'2027-01-04');
  const resumed = resume(paused,'2027-01-02');
  assert.equal(schedule(resumed,'2027-01-02').next.start,'2027-01-04');
  assert.equal(schedule(keepLonger(resumed,6,2),'2027-01-02').next.start,'2027-01-06');
});

test('historisk rättning håller senare registrerade ändringar intakta och kan räkna om från vald skena', () => {
  const initial = changeTo(changeTo(switchPlan(),7,DEC30),8,'2027-01-07');
  assert.equal(editChangeDate(initial,7,'actual','2027-01-08',true,'2027-01-09'), null);
  const updated = editChangeDate(initial,7,'actual','2026-12-29',true,'2027-01-09');
  assert.equal(updated.changes[2], initial.changes[2]);
  assert.equal(schedule(updated,'2027-01-09').next.start,'2027-01-12');
});


test('en ny användningsperiod för samma skena överlever en datumrättning', () => {
  const first = changeTo(switchPlan(), 7, DEC30);
  const returned = changeTo(first, 6, '2027-01-01');
  const current = changeTo(returned, 7, '2027-01-03');
  const corrected = editChangeDate(current, 7, 'actual', '2027-01-02', true, '2027-01-04');
  assert.deepEqual(corrected.changes.slice(0, -1), returned.changes);
  assert.equal(dayEvents(corrected, schedule(corrected, '2027-01-04'), DEC30).change, 7);
});

test('en datumrättning kan inte behålla ett nästa byte som redan passerats', () => {
  assert.equal(editChangeDate(switchPlan(), 7, 'register', '2027-01-08', false, '2027-01-08'), null);
  const fixed = editChangeDate(switchPlan(), 7, 'register', '2027-01-08', true, '2027-01-08');
  assert.equal(schedule(fixed, '2027-01-08').next.plannedStart, '2027-01-15');
});

test('ogiltigt skennummer och storleksändring av avslutad omgång avvisas', () => {
  const state = switchPlan();
  assert.equal(changeTo(state, 6.5, DEC30), state);
  const later = changeTo({ ...state, phases: [...state.phases, { id: 'later', count: 8, interval: 7 }] }, 14, DEC30);
  assert.equal(updatePhase(later, 0, { ...later.phases[0], count: 15 }), later);
  assert.equal(updatePhase(later, 0, null), later);
});
