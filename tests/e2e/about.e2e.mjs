// "What is Fundus?" (/about): the page to send someone who has never heard of Fundus. Its ways in,
// its examples' tools, the button that passes it on, both languages, and the layout from the smallest
// phone up.

const german = (page) => page.addInitScript(() => localStorage.setItem('fundus:prefs', JSON.stringify({ language: 'de' })));

export default {
  'from the end of the home, and back to it': async (t) => {
    const { page, assert } = t;
    await t.open('/');
    const way = page.locator('main').getByRole('link', { name: 'What is Fundus?' });
    await way.click();
    await page.getByRole('heading', { level: 1, name: 'What is Fundus?' }).waitFor();
    assert.ok(page.url().endsWith('/about'));
    assert.equal(await page.title(), 'What is Fundus?');
    assert.equal(await page.evaluate(() => scrollY), 0, 'from its top');
    await page.getByRole('link', { name: 'See all tools' }).click();
    await page.locator('a.row').first().waitFor();
    assert.equal(await page.title(), 'Fundus');
  },

  'from Settings, which closes': async (t) => {
    const { page } = t;
    await t.open('/count-words');
    await page.locator('ewo-settings-button').click();
    await page.locator('ewo-sheet.settings').getByRole('link', { name: 'What is Fundus?' }).click();
    await page.getByRole('heading', { level: 1, name: 'What is Fundus?' }).waitFor();
    await page.waitForFunction(() => !document.querySelector('ewo-sheet.settings')?.open);
  },

  'every example opens its tool': async (t) => {
    const { page, assert } = t;
    await t.open('/about');
    const links = page.locator('.cases a');
    assert.equal(await links.count(), 8);
    for (let i = 0; i < 8; i++) {
      const name = (await links.nth(i).locator('.to').innerText()).trim();
      await links.nth(i).click();
      await page.getByRole('heading', { level: 1, name, exact: true }).waitFor();
      await page.goBack();
      await page.locator('.cases').waitFor();
    }
  },

  'sending it: the share sheet where there is one, else the link is copied': async (t) => {
    const { page, assert, engine } = t;
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'share', { configurable: true, value: (data) => ((window.sent = data), Promise.resolve()) });
    });
    await t.open('/about');
    const send = page.getByRole('button', { name: 'Send this page to someone' });
    await send.click();
    assert.deepEqual(await page.evaluate(() => window.sent), { title: 'What is Fundus?', url: `${t.base}/about` });
    await page.evaluate(() => Object.defineProperty(navigator, 'share', { configurable: true, value: undefined }));
    await send.click();
    await page.getByText('Link copied').waitFor();
    if (engine === 'chromium') assert.equal(await page.evaluate(() => navigator.clipboard.readText()), `${t.base}/about`);
  },

  'English and German fit from the smallest phone to the computer': async (t) => {
    const { page, assert } = t;
    for (const lang of ['en', 'de']) {
      if (lang === 'de') await german(page);
      for (const width of [320, 390, 768, 860, 1280]) {
        await page.setViewportSize({ width, height: 844 });
        await t.open('/about');
        assert.equal(await page.locator('h1').innerText(), lang === 'de' ? 'Was ist Fundus?' : 'What is Fundus?');
        assert.deepEqual(await t.audit(), [], `${lang} at ${width} px`);
        if (width === 390 || width === 1280) await page.screenshot({ path: `test-results/about-${lang}-${width}.png`, fullPage: true });
      }
    }
  },
};
