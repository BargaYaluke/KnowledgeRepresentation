// Optional browser regression test. Install Playwright and Chromium, then run
// node test_entryfilm.cjs against the running game. Every check uses a fresh
// browser context and cannot change a player's existing game.
'use strict';
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = process.env.ABYSS_URL || 'http://127.0.0.1:8042/';
async function run(browser, viewport, reducedMotion) {
  const context = await browser.newContext({viewport, reducedMotion});
  try {
    const page = await context.newPage();
    const writes = [], errors = [];
    page.on('request', r => { if (r.method() === 'POST') writes.push(r.url()); });
    page.on('pageerror', e => errors.push(e.message));
    const film = page.locator('#overlay[data-film]');
    const next = page.locator('#guide-next');
    const state = async () => (await (await context.request.get(new URL('api/state', url).href)).json()).state;
    await page.goto(url);
    await page.locator('#start:enabled').click();
    for (const [i, role] of ['engineer', 'hauler'].entries()) {
      if (i) await next.click();
      await page.locator('#overlay[data-film="' + role + '"]').waitFor();
      await page.waitForFunction(() => document.querySelector('.entry-hero')?.naturalWidth > 0);
      const measurements = await film.evaluate(el => ({
        w: el.clientWidth, sw: el.scrollWidth, sh: el.scrollHeight, h: el.clientHeight,
        art: el.querySelector('.entry-hero').getBoundingClientRect().toJSON(),
        rule: el.querySelector('.entry-rule').getBoundingClientRect().toJSON(),
        animation: getComputedStyle(el.querySelector('.entry-hero')).animationName
      }));
      assert.ok(measurements.sw <= measurements.w + 1, 'No horizontal clipping');
      assert.ok(measurements.art.height > viewport.height * .27, 'Hero art must stay prominent');
      if (viewport.width >= 1000) assert.ok(measurements.art.width > viewport.width / 2);
      if (reducedMotion === 'reduce') assert.equal(measurements.animation, 'none');
      if (process.env.ABYSS_SCREENSHOTS) await page.screenshot({path: require('node:path').join(process.env.ABYSS_SCREENSHOTS, 'entry-' + viewport.width + '-' + role + '.png'), animations:'disabled'});
    }
    await page.keyboard.press('w');
    await page.reload();
    await page.locator('#overlay[data-film="hauler"]').waitFor();
    assert.match(await film.innerText(), /只有你带着箱子/);
    await page.keyboard.press('Escape');
    await page.getByRole('heading', { name: '第一站，中央枢纽' }).waitFor();
    await next.click();
    await next.click();
    await page.locator('#brief-done').click();
    const initial = await state();
    assert.equal(initial.turn, 0);
    await page.locator('[data-open=settings]:visible').click();
    await page.locator('#dossier-replay').click();
    await page.locator('#overlay[data-film="engineer"]').waitFor();
    await next.click();
    await page.getByRole('button', {name:'上一幕'}).click();
    await page.locator('.entry-skip').click();
    await page.locator('#overlay[data-view=settings]').waitFor();
    await page.keyboard.press('Escape');
    assert.deepEqual((await state()).oxygen, initial.oxygen);
    assert.deepEqual(writes, []);
    assert.deepEqual(errors, []);
    console.log(viewport.width + 'x' + viewport.height + ' ' + reducedMotion + ' passed');
  } finally { await context.close(); }
}
(async () => {
  const browser = await chromium.launch();
  try {
    await run(browser, {width:1440, height:900}, 'no-preference');
    await run(browser, {width:390, height:844}, 'reduce');
    await run(browser, {width:320, height:640}, 'reduce');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
