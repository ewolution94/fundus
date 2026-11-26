// F-917 This browser: what the page is told, against what Playwright set up (the viewport, the time
// zone, the locale, the colour scheme), live on a resize and a changed preference; the slow
// questions (codecs, GPU, storage) answered; Markdown and JSON to copy; German.

const fact = (page, key) => page.locator(`[data-fact="${key}"]`).first();
const factText = async (page, key) => (await fact(page, key).locator('dd, .brw-v').first().textContent()).trim();
/** Until a fact reads `value` (a change lands on the next frame). */
const factIs = (page, key, value) =>
  page.waitForFunction(([k, v]) => document.querySelector(`[data-fact="${k}"] .brw-v`)?.textContent.trim() === v, [key, value]);

export default {
  async 'the sizes the page is given, live on a resize'({ open, page, assert }) {
    await open('/this-browser');
    await page.locator('.brw-big b', { hasText: '1280 × 900' }).waitFor();
    assert.equal(await factText(page, 'viewport'), '1280 × 900');
    const dpr = await page.evaluate(() => devicePixelRatio);
    assert.equal(await factText(page, 'dpr'), String(dpr));
    await page.setViewportSize({ width: 700, height: 600 });
    await page.locator('.brw-big b', { hasText: '700 × 600' }).waitFor();
    assert.equal(await factText(page, 'viewport'), '700 × 600');
    assert.match(await factText(page, 'visualViewport'), /^700 × 600 · zoom 1×$/);
    assert.equal(await factText(page, 'safeArea'), 'top 0 · right 0 · bottom 0 · left 0');
  },

  async 'preferences follow the system while the page is open'({ open, page, assert }) {
    await open('/this-browser');
    await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
    await factIs(page, 'colorScheme', 'dark');
    await factIs(page, 'reducedMotion', 'reduce');
    await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' });
    await factIs(page, 'colorScheme', 'light');
    await factIs(page, 'reducedMotion', 'no-preference');
    assert.equal(await factText(page, 'pointer'), 'fine');
  },

  async 'language and time: Berlin, en-US'({ open, page, assert }) {
    await open('/this-browser');
    assert.equal(await factText(page, 'timeZone'), 'Europe/Berlin');
    const offset = await page.evaluate(() => -new Date().getTimezoneOffset());
    assert.equal(await factText(page, 'offset'), offset === 120 ? 'UTC+02:00' : 'UTC+01:00');
    assert.equal(await factText(page, 'locale'), 'en-US');
    assert.equal(await factText(page, 'numbers'), '1,234,567.891');
    assert.match(await factText(page, 'dates'), /^3\/8\/2026, 2:05:09\sPM$/);
    assert.equal(await factText(page, 'hourCycle'), 'h12');
  },

  async 'the slow questions are answered: codecs, graphics, storage'({ open, page, assert, engine }) {
    await open('/this-browser');
    // Every codec cell is a yes, a no or a dash (no way to ask), never still asking.
    await page.waitForFunction(() => document.querySelectorAll('[data-fact="h264"] td').length === 4 && ![...document.querySelectorAll('.brw-codecs td')].some((td) => td.textContent.trim() === '…'));
    for (const key of ['h264', 'hevc', 'vp9', 'av1', 'aac', 'opus'])
      for (const cell of await fact(page, key).locator('td').allInnerTexts()) assert.match(cell.trim(), /^(YES|NO|–)$/i, `${key}: ${cell}`);
    // Every engine here plays VP9 and Opus.
    assert.match((await fact(page, 'vp9').locator('td').first().innerText()).trim(), /^yes$/i);
    assert.match((await fact(page, 'opus').locator('td').first().innerText()).trim(), /^yes$/i);
    await page.locator('[data-fact="webgl"] .brw-v:not(.pending)').waitFor();
    assert.notEqual(await factText(page, 'webgl'), 'asking …');
    await page.locator('[data-fact="storage"] .brw-v:not(.pending)').waitFor();
    if (engine === 'chromium') assert.match(await factText(page, 'storage'), /used of/);
    assert.equal(await factText(page, 'isolated'), 'yes', 'the page is cross-origin isolated');
    assert.equal(await factText(page, 'cookies'), 'yes');
    assert.equal(await factText(page, 'has'), 'yes');
    assert.equal(await factText(page, 'containerQueries'), 'yes');
    assert.equal((await page.locator('.brw-ua').innerText()).trim(), await page.evaluate(() => navigator.userAgent));
  },

  async 'copied as Markdown and JSON'({ open, page, assert, clipboard, engine, sees }) {
    await open('/this-browser');
    await page.setViewportSize({ width: 820, height: 700 });
    await page.locator('.brw-big b', { hasText: '820 × 700' }).waitFor();
    await page.waitForFunction(() => !document.querySelector('.brw-v.pending') && ![...document.querySelectorAll('.brw-codecs td')].some((td) => td.textContent.trim() === '…'));
    await page.getByRole('button', { name: 'Copy as Markdown' }).click();
    await sees('Copied');
    if (engine === 'chromium') {
      const md = await clipboard();
      assert.match(md, /^## This browser\n\nRead by Fundus \(F-917\) on \d{4}-\d\d-\d\d \d\d:\d\d, UTC\+0[12]:00\.\n/);
      assert.ok(md.includes('### Screen\n\n| | |\n|---|---|\n| Viewport | 820 × 700 |\n'), md);
      assert.ok(md.includes('| Time zone | Europe/Berlin |'));
      assert.ok(md.includes('| Cross-origin isolated | yes |'));
      assert.ok(md.includes('### Codecs') && md.includes('| VP9 | plays yes'));
      assert.ok(!md.includes('asking'), 'every question answered before the copy');
    }
    await page.getByRole('button', { name: 'Copy as JSON' }).click();
    if (engine === 'chromium') {
      await page.waitForFunction(async () => (await navigator.clipboard.readText()).startsWith('{'));
      const j = JSON.parse(await clipboard());
      assert.equal(j.read.by, 'Fundus F-917');
      assert.deepEqual(j.screen.viewport, { width: 820, height: 700 });
      assert.equal(j.locale.timeZone, 'Europe/Berlin');
      assert.deepEqual(j.locale.languages, ['en-US']);
      assert.equal(j.browser.isolated, true);
      assert.equal(typeof j.codecs.vp9.plays, 'boolean');
      assert.equal(j.features.has, true);
    }
  },

  async 'in German'({ open, page, sees, assert }) {
    await open('/this-browser');
    await page.evaluate(() => localStorage.setItem('fundus:prefs', JSON.stringify({ language: 'de' })));
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    await sees('Sprache und Zeit');
    await sees('Als Markdown kopieren');
    assert.equal(await factText(page, 'cookies'), 'ja');
    await page.locator('[data-fact="storage"] .brw-v:not(.pending)').waitFor();
  },

  async 'looks'({ open, page, shot }) {
    await open('/this-browser');
    await page.waitForFunction(() => !document.querySelector('.brw-v.pending'));
    await shot('390', 390);
    await shot('1280', 1280);
  },

  async 'fits a phone'({ open, page, fitsPhone }) {
    await open('/this-browser');
    await page.waitForFunction(() => !document.querySelector('.brw-v.pending'));
    await fitsPhone();
  },
};
