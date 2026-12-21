import { test } from 'node:test';
import assert from 'node:assert/strict';
import { schedule, changeTo, keepLonger, keepUntil } from '../www/js/schedule.js';
import { defaults, setup } from '../www/js/store.js';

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
