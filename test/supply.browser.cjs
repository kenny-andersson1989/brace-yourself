const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    args: ['--no-sandbox'],
  });
  try {
    for (const [width, height] of [[320, 568], [390, 844]]) {
      const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(process.env.APP_URL || 'http://127.0.0.1:3000');
      await page.evaluate(async () => {
        const { ctx, go } = await import('/js/core.js');
        const { defaults, setup } = await import('/js/store.js');
        const { todayStr } = await import('/js/dates.js');
        (await import('/js/i18n.js')).setLang('sv');
        ctx.state = setup(defaults(), { total: 24, current: 8, startedOn: todayStr(), interval: 10, wearGoal: 22 });
        go('logg');
      });

      assert.equal(await page.locator('#view h1').textContent(), 'Min resa');
      assert.equal(await page.locator('.journey-next + .supply-row').count(), 1);
      await page.locator('[data-tab="idag"]').click();
      assert.equal(await page.locator('#view h1').textContent(), 'Överblick');
      assert.equal(await page.locator('[data-act="timeline"]').count(), 1);
      await page.locator('.dial-link').click();
      assert.ok(await page.locator('.sheet').isVisible());
      await page.keyboard.press('Escape');
      await page.locator('[data-tab="schema"]').click();
      const tooth = page.locator('.cal-day[aria-current="date"] .cal-tooth');
      assert.equal(await tooth.locator('svg').count(), 1);
      assert.equal(await tooth.locator('span').textContent(), String(new Date().getDate()));
      assert.equal(await tooth.evaluate(el => getComputedStyle(el).outlineStyle), 'solid');
      await page.locator('[data-tab="logg"]').click();

      const jawBelowModel = await page.locator('.journey-model').evaluate(container => {
        const model = container.querySelector('.tray-stage').getBoundingClientRect();
        const jaw = container.querySelector('.tray-bar').getBoundingClientRect();
        return model.height >= 135 && Math.abs(model.bottom - jaw.top) <= 1;
      });
      assert.ok(jawBelowModel);
      await page.locator('[data-jaw="lower"]').click();
      assert.equal(await page.locator('[data-jaw="lower"]').getAttribute('aria-pressed'), 'true');

      const supply = page.locator('.supply-row');
      assert.match(await supply.textContent(), /ej angivet/);
      await supply.getByRole('button', { name: 'Ange' }).click();
      await page.locator('#supply-last').selectOption('8');
      await page.locator('[data-supply-save]').click();
      assert.match(await supply.textContent(), /Hemma: 8 · 0 extra · Ring tandläkaren/);
      assert.ok(await supply.locator(':scope > span').evaluate(el => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return new Set([...range.getClientRects()].map(rect => rect.top)).size === 1;
      }));
      assert.equal(await supply.locator('> svg').count(), 1);
      const current = page.locator('.trip-grid [aria-current="step"]');
      assert.equal(await current.textContent(), '8');
      assert.equal(await page.locator('.trip-grid [data-act="tray-details"] svg').count(), 0);
      assert.equal(await page.locator('.trip-grid .done').first().evaluate(tile => getComputedStyle(tile, '::after').content), 'none');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

      const plus = page.getByRole('button', { name: 'Lägg till fler skenor' });
      if (width === 320) {
        assert.equal(await plus.count(), 0);
        await page.getByRole('button', { name: 'Fler skenor', exact: true }).click();
      }
      assert.equal(await plus.evaluate(button => button.previousElementSibling.textContent), '24');
      await plus.click();
      await page.locator('#p-count').fill('2');
      await page.locator('[data-act="phase-save"]').click();
      assert.equal(await page.evaluate(async () => (await import('/js/core.js')).ctx.sched.total), 26);
      await page.getByRole('button', { name: 'Fler skenor', exact: true }).click();
      assert.equal(await plus.evaluate(button => button.previousElementSibling.textContent), '26');

      await supply.getByRole('button', { name: 'Ändra' }).click();
      assert.equal(await page.locator('#supply-last').inputValue(), '8');
      await page.locator('#supply-last').selectOption('');
      await page.locator('[data-supply-save]').click();
      assert.match(await supply.textContent(), /ej angivet/);
      assert.deepEqual(errors, []);
      console.log(`PASS ${width}×${height}: jaw controls, compact stock, numbered tiles and adding aligners.`);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
