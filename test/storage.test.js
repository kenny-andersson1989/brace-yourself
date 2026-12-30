import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults, setup, save, loadProfile, queueRestore, finishRestore } from '../www/js/store.js';

test('skadad profil skrivs inte över och ett gammalt decimalindex kan återställas', () => {
  const data = new Map([['braceyourself.v1', '{']]);
  globalThis.localStorage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  try {
    assert.ok(loadProfile().error);
    assert.equal(data.get('braceyourself.v1'), '{');
    const before = setup(defaults(), { total: 14, interval: 7, current: 7, startedOn: '2026-12-23', wearGoal: 22 });
    const corrupt = { idx: 6.5, date: '2026-12-29' };
    save({ ...before, changes: [...before.changes, corrupt] });
    assert.deepEqual(loadProfile().state.changes, before.changes);
    assert.deepEqual(loadProfile().state.unreadableChanges, [corrupt]);
  } finally { delete globalThis.localStorage; }
});

test('ett avbrott i återställningen lämnar den gamla profilen tills bildtransaktionen är klar', async () => {
  const data = new Map();
  globalThis.localStorage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  };
  try {
    save({ ...defaults(), questions: 'Tidigare anteckning' });
    const restored = { ...defaults(), questions: 'Från kopian' };
    queueRestore(restored);
    assert.equal(await finishRestore(async () => null), null);
    assert.equal(loadProfile().state.questions, 'Tidigare anteckning');
    const marker = queueRestore(restored);
    assert.deepEqual(await finishRestore(async () => marker), restored);
    assert.equal(loadProfile().state.questions, 'Från kopian');
  } finally { delete globalThis.localStorage; }
});

test('en äldre heltalsplan som appen har kunnat skapa kan återställas', async () => {
  globalThis.localStorage = { getItem: () => null };
  try {
    const { validateBackup } = await import('../www/js/screens/more.js');
    const state = setup(defaults(), { total: 14, interval: 7, current: 7, startedOn: '2026-12-23', wearGoal: 22 });
    state.phases.push({ id: 'legacy', name: 'Äldre omgång', count: 1001, interval: 7 });
    assert.equal(validateBackup({ app: 'braceyourself', version: 1, state, photos: [] }).phases[1].count, 1001);
  } finally { delete globalThis.localStorage; }
});
