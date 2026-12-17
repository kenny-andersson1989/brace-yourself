import { test } from 'node:test';
import assert from 'node:assert/strict';
import { day, takeOut, putIn, isOut, average } from '../www/js/wear.js';

const H = 3600000;
const t = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime();

test('bärtid för en hel dag minus tid ute', () => {
  let st = { out: [], wearSince: t(10, 0) };
  st = putIn(takeOut(st, t(15, 8)), t(15, 8, 30));
  st = putIn(takeOut(st, t(15, 12)), t(15, 12, 45));
  const r = day(st, '2026-12-15', t(17, 10));
  assert.equal(r.out, 1.25 * H);
  assert.equal(r.worn, 22.75 * H);
  assert.equal(r.partial, false);
});

test('ute över midnatt delas mellan dagarna', () => {
  let st = { out: [], wearSince: t(10, 0) };
  st = putIn(takeOut(st, t(15, 23)), t(16, 1));
  assert.equal(day(st, '2026-12-15', t(17, 0)).out, 1 * H);
  assert.equal(day(st, '2026-12-16', t(17, 0)).out, 1 * H);
});

test('idag räknas fram till nu och pågående uttag räknas', () => {
  let st = takeOut({ out: [], wearSince: t(10, 0) }, t(17, 10));
  assert.equal(isOut(st), true);
  const r = day(st, '2026-12-17', t(17, 10, 30));
  assert.equal(r.worn, 10 * H);
  assert.equal(r.out, 0.5 * H);
});

test('dagar före spårningen saknar värde', () => {
  assert.equal(day({ out: [], wearSince: t(17, 9) }, '2026-12-16', t(17, 12)), null);
});

test('snittet tar bara hela dagar', () => {
  const st = { out: [{ s: t(16, 12), e: t(16, 14) }], wearSince: t(15, 0) };
  assert.equal(average(st, 7, t(17, 12)), 23 * H);
});

test('ett feltryck kortare än en minut sparas inte', () => {
  let st = takeOut({ out: [], wearSince: t(10, 0) }, t(17, 10));
  st = putIn(st, t(17, 10) + 20000);
  assert.equal(st.out.length, 0);
});
