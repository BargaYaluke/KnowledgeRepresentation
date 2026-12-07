/* Optional Chromium integration check. Start the local game, then run this
 * file with the Playwright package and its Chromium browser installed. */
'use strict';
const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = process.env.ABYSS_URL || 'http://127.0.0.1:8042/';

async function trial(browser, width, height, branch) {
  const context = await browser.newContext({viewport: {width, height}, reducedMotion: 'reduce'});
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(7000);
    const errors = [], writes = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => { if (r.method() === 'POST') writes.push(r.url()); });
    const get = s => page.locator(s);
    const state = async () => (await (await context.request.get(new URL('api/state', url).href)).json()).state;
    const command = async cmd => {
      const replies = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('/api/action'));
      await get('#play-screen [data-command="' + cmd + '"]:visible').first().click();
      const response = await replies;
      assert.equal(response.status(), 200);
      const s = (await response.json()).state;
      if (s.outcome === 'playing') {
        await page.waitForFunction(t => Number(document.querySelector('#turn').textContent) === t, s.turn);
        if (await get('#brief-done').isVisible()) await get('#brief-done').click();
      } else await get('#end-screen').waitFor();
      return s;
    };
    await page.goto(url);
    await get('#start:enabled').click();
    for (const role of ['engineer', 'hauler']) {
      const film = get('#overlay[open][data-film="' + role + '"]');
      await film.waitFor();
      await page.waitForFunction(() => document.querySelector('.entry-hero')?.naturalWidth > 0);
      const b = await film.boundingBox();
      assert.ok(b.width >= width * .97 && b.height >= height * .97, 'cinematic should fill the viewport');
      assert.equal(await film.locator('.entry-hero').evaluate(el => getComputedStyle(el).animationName), 'none');
      await film.locator('#guide-next').click();
    }
    await get('#close').click();
    await get('#brief-done').click();
    await get('#play-screen [data-open=settings]').click();
    await get('#dossier-replay').click();
    await page.keyboard.press('Escape');
    await get('#overlay[data-view=settings]').waitFor();
    await get('#close').click();
    assert.equal((await state()).turn, 0);
    assert.equal(writes.length, 0, 'reading or skipping must not submit an action');

    for (const cmd of ['e', 's', 'equalize(pump)', 'e', 'n']) await command(cmd);
    assert.equal((await state()).turn, 5);
    assert.ok(await get('.cast-hauler').isVisible());
    assert.ok(!(await get('.cast-engineer').count()));
    assert.equal(await get('#actions button.action-priority').first().getAttribute('data-command'), 'take(black_box)');
    const waiting = get('#actions .wait-preview');
    await waiting.locator('summary').click();
    assert.match(await waiting.innerText(), /夹取|取件|夹走/);
    assert.equal(writes.length, 5);
    const s = await command(branch === 'pass' ? 'wait' : 'take(black_box)');
    assert.equal(s.outcome, 'playing');
    assert.equal(s.turn, 6);
    assert.equal(s.inventory.some(i => i.id === 'black_box'), branch !== 'pass');
    if (branch === 'escape') {
      assert.match(s.zh.forecast, /截停/);
      const follow = await command('s');
      assert.equal(follow.positions.hauler, follow.room);
      assert.equal(follow.outcome, 'playing');
      await command('s');
      assert.match(await get('#moves [data-command="n"]').innerText(), /搬运机可截停/);
      assert.ok(await get('.cast-technician').isVisible());
      await command('w');
      assert.equal(await get('.cast-hauler').count(), 0);
      assert.equal((await command('escape')).outcome, 'won');
    }
    assert.deepEqual(errors, []);
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth + 1));
  } finally {
    await context.close();
  }
}
(async () => {
  const browser = await chromium.launch();
  try {
    await trial(browser, 1366, 800, 'escape');
    await trial(browser, 320, 640, 'pass');
    console.log('Two real dives passed: cinematic, replay, waiting preview, contested pickup and Bell extraction.');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
