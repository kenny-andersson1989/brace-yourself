import test from 'node:test';
import assert from 'node:assert/strict';
import { defaults, setup } from '../www/js/store.js';
import { todayStr } from '../www/js/dates.js';

globalThis.localStorage = { getItem: () => null };
const { ctx } = await import('../www/js/core.js');
const today = await import('../www/js/screens/today.js');
const calendar = await import('../www/js/screens/plan.js');
const journey = await import('../www/js/screens/log.js');
const photos = await import('../www/js/screens/photosView.js');

function treatment() {
  ctx.state = setup(defaults(), {
    total: 70, current: 33, startedOn: todayStr(), interval: 7, wearGoal: 22, changeTime: '20:00'
  });
}

test('Idag visar tidslinjen och Min resa visar veckan även med gamla sparade snabbval', () => {
  treatment();
  ctx.state.settings.shortcuts = ['routines','journal'];
  const html = today.render();
  assert.match(html,/class="day-strip"/);
  assert.doesNotMatch(html,/week-day|pause-options|correct-return/);
  assert.equal(journey.render().match(/class="week-day /g)?.length, 7);
  assert.doesNotMatch(html, /data-act="(?:routines|journal|journey|shortcuts)"/);
});

test('en lång behandling visar aktuell grupp och en separat kalender', () => {
  treatment();
  const html = journey.render();
  assert.equal(html.match(/aria-label="Skena \d+"/g)?.length, 12);
  assert.match(html, /aria-pressed="true" aria-label="Skena 33"/);
  assert.match(html, /clear-aligner.png/);
  const month = calendar.render();
  assert.match(month, />Kalender<\/h1>/);
  assert.doesNotMatch(month, /data-act="journey"|clear-aligner.png/);
});

test('fotofliken erbjuder bara frontfoto och har kvar galleriet', () => {
  treatment();
  const html = photos.render();
  assert.match(html, /data-act="capture"/);
  assert.match(html, /data-act="gallery"/);
  assert.doesNotMatch(html, /data-act="angle"|angle-select|data-count/);
});
