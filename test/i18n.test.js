import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import en from '../www/js/lang/en.js';
import { allKeys, extract } from './i18n-keys.js';
import { t, tn, setLang, resolveLang } from '../www/js/i18n.js';

test('varje text i appen har en engelsk översättning', () => {
  const missing = [...allKeys(fileURLToPath(new URL('../www/js', import.meta.url)))].filter((k) => !(k in en));
  assert.deepEqual(missing, []);
});

test('översättningarna har samma platshållare som svenskan', () => {
  const ph = (s) => (s.match(/\{\d+\}/g) || []).sort().join();
  const wrong = Object.entries(en).filter(([sv, e]) => ph(sv) !== ph(e)).map(([sv]) => sv);
  assert.deepEqual(wrong, []);
});

test('t och tn byter språk', () => {
  setLang('en');
  assert.equal(t`Skena ${3}`, 'Aligner 3');
  assert.equal(tn(1, 'skena', 'skenor'), '1 aligner');
  assert.equal(tn(4, 'foto', 'foton'), '4 photos');
  assert.equal(t('Okänd text'), 'Okänd text');
  setLang('sv');
  assert.equal(t`Skena ${3}`, 'Skena 3');
  assert.equal(resolveLang('en'), 'en');
});

test('nyckelsökningen hittar mallar, villkor och flertal', () => {
  const k = extract("t`Hej ${a} och ${b}`; t(x ? 'Ett' : 'Två'); tn(n, 'dag', 'dagar'); toast('Inte');");
  assert.deepEqual([...k].sort(), ['Ett', 'Hej {0} och {1}', 'Två', 'dag', 'dagar']);
});
