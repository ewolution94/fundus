// Shelf colours (plans/fundus/colour.html, idea A, the user's pick 2026-12-02), as divider cards since
// 2026-12-04 (plans/fundus/colour-wall.html, idea 2): in the list each shelf opens with a solid band
// in its colour and its figures are drawn in it, the numbers in ink; on the wall a divider card in
// the shelf's colour opens the shelf in place of the heading (kept for screen readers) and the
// drawers are ink. The words on every band and card at 4.5:1 or more in light and dark. Settings →
// General → Colours turns it to Monochrome, the look from before: plain headings, no cards, ink
// figures, on this device, before first paint after a reload. The register marks its chip with a
// straight yellow box (the user, 2026-12-02: the slanted stroke broke across the computer's register).

const sheet = (page) => page.locator('ewo-sheet.settings');

/** Contrast of the words on each visible shelf band (the list) or divider card (the wall) against its ground. */
const labels = (page, sel = '.sec[data-shelf]:not(.wall) > .h, .drawers .div .dnm') =>
  page.evaluate((sel) => {
    const c = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
    const rgb = (css) => {
      c.clearRect(0, 0, 1, 1);
      c.fillStyle = css;
      c.fillRect(0, 0, 1, 1);
      return [...c.getImageData(0, 0, 1, 1).data.slice(0, 3)];
    };
    const lum = ([r, g, b]) => {
      const f = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const ratio = (a, b) => {
      const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
      return (x + 0.05) / (y + 0.05);
    };
    return [...document.querySelectorAll(sel)]
      .filter((el) => el.getBoundingClientRect().height > 1)
      .map((el) => {
        const holder = el.closest('.div') ?? el;
        const ground = getComputedStyle(holder).backgroundColor;
        return { shelf: el.closest('[data-shelf]').dataset.shelf, ground, ratio: ground === 'rgba(0, 0, 0, 0)' ? 0 : ratio(rgb(getComputedStyle(el).color), rgb(ground)) };
      });
  }, sel);

const openGeneral = async (t, width) => {
  await t.page.setViewportSize({ width, height: width < 720 ? 844 : 900 });
  await t.page.keyboard.press(',');
  await sheet(t.page).locator(width < 720 ? '[part=rows]' : '[role=tablist]').waitFor();
  await t.page.waitForTimeout(400);
  if (width < 720) {
    await sheet(t.page).locator('ewo-settings-sections [part=row]', { hasText: 'General' }).click();
    await t.page.waitForTimeout(400);
  }
};

export default {
  'shelf colours by default: a band per shelf in the list, a divider card per shelf on the wall, readable in light and dark': async (t) => {
    const { page, assert } = t;
    await page.setViewportSize({ width: 1280, height: 900 });
    for (const scheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: scheme });
      await t.open('/');
      assert.equal(await page.evaluate(() => document.documentElement.dataset.palette), undefined, 'colour is the default');
      for (const view of ['List', 'Wall']) {
        await page.getByRole('button', { name: view, exact: true }).click();
        if (view === 'Wall') await page.locator('.drawers .div').first().waitFor();
        const all = await labels(page);
        assert.equal(all.length, 8, `${view} in ${scheme}: one ${view === 'List' ? 'band' : 'card'} per shelf, ${all.length}`);
        for (const l of all) assert.ok(l.ratio >= 4.5, `${view}, ${l.shelf} in ${scheme}: ${l.ratio.toFixed(2)}:1 on ${l.ground}`);
        assert.equal(new Set(all.map((l) => l.ground)).size, 8, `one colour per shelf in ${scheme}: ${all.map((l) => l.ground).join(', ')}`);
        const ink = await page.evaluate(() => getComputedStyle(document.body).color);
        if (view === 'List') {
          // The figures in the shelf's colour, the numbers in ink.
          const [fig, no] = await page.evaluate(() => [getComputedStyle(document.querySelector('.sec[data-shelf="photo"] .row .fig')).color, getComputedStyle(document.querySelector('.sec[data-shelf="photo"] .row .no')).backgroundColor]);
          assert.notEqual(fig, ink, 'the figure takes its shelf colour');
          assert.equal(no, 'rgba(0, 0, 0, 0)', 'the number in ink, on no label');
        } else {
          // The drawers in ink; the heading hidden from the eye only.
          assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('[data-drawer="convert"]')).color), ink, 'the drawers in ink');
          assert.equal(await page.locator('.sec.wall[data-shelf] > .h').first().evaluate((el) => el.getBoundingClientRect().height), 1, 'the heading only for screen readers');
          assert.equal(await page.getByRole('heading', { name: /Photo/ }).count(), 1, 'still a heading');
        }
      }
      await page.screenshot({ path: `test-results/palette-colour-dark${t.engine === 'webkit' ? '-webkit' : ''}.png` });
      await page.getByRole('button', { name: 'List', exact: true }).click();
    }
  },

  'the register: the chosen chip in a straight yellow box': async (t) => {
    const { page, assert } = t;
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.emulateMedia({ colorScheme: 'light' });
    await t.open('/');
    const chosen = page.locator('.register .chip[aria-pressed="true"]');
    const style = await chosen.evaluate((el) => {
      const s = getComputedStyle(el);
      return { image: s.backgroundImage, colour: s.backgroundColor };
    });
    assert.equal(style.image, 'none', 'no slanted stroke');
    assert.equal(style.colour, 'rgb(255, 225, 74)', 'the yellow, flat');
    await page.locator('.register .chip', { hasText: 'PDF' }).click();
    assert.equal(await page.locator('.register .chip', { hasText: 'PDF' }).evaluate((el) => getComputedStyle(el).backgroundImage), 'none');
  },

  'Settings → Colours: Monochrome brings the old look back, on this device, after a reload too': async (t) => {
    const { page, assert } = t;
    await page.emulateMedia({ colorScheme: 'light' });
    await t.open('/');
    for (const width of [390, 1280]) {
      await openGeneral(t, width);
      const group = sheet(page).getByRole('radiogroup', { name: 'Colours' });
      await group.waitFor();
      assert.equal(await group.getByRole('radio', { name: 'Shelf colours' }).getAttribute('aria-checked'), 'true');
      if (width === 390) {
        assert.deepEqual(await t.audit(), [], 'General fits at 390 px');
        await page.screenshot({ path: `test-results/palette-setting-phone${t.engine === 'webkit' ? '-webkit' : ''}.png` });
      }
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
      if (width === 390) await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
    }

    await openGeneral(t, 1280);
    await sheet(page).getByRole('radio', { name: 'Monochrome' }).click();
    await page.waitForFunction(() => document.documentElement.dataset.palette === 'mono');
    assert.equal(await sheet(page).getByRole('radio', { name: 'Monochrome' }).getAttribute('aria-checked'), 'true');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    const bands = await labels(page);
    assert.equal(bands.length, 8);
    for (const l of bands) assert.equal(l.ground, 'rgba(0, 0, 0, 0)', `${l.shelf}: a plain heading in monochrome`);
    const fig = await page.evaluate(() => getComputedStyle(document.querySelector('.row[data-shelf="photo"] .fig')).color);
    assert.equal(fig, await page.evaluate(() => getComputedStyle(document.body).color), 'figures in ink again');
    await page.getByRole('button', { name: 'Wall', exact: true }).click();
    await page.locator('[data-drawer]').first().waitFor();
    assert.equal(await page.locator('.drawers .div:visible').count(), 0, 'no divider cards');
    assert.ok((await page.locator('.sec.wall[data-shelf] > .h').first().evaluate((el) => el.getBoundingClientRect().height)) > 20, 'the headings back on the wall');
    await page.getByRole('button', { name: 'List', exact: true }).click();

    // The phone's list of sections says so, short.
    await openGeneral(t, 390);
    await page.keyboard.press('Escape');
    await sheet(page).locator('ewo-settings-sections [part=rows]').waitFor();
    assert.equal(await sheet(page).locator('ewo-settings-sections [part=row]', { hasText: 'General' }).locator('[part=summary]').innerText(), 'English · Default · Mono');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    await page.setViewportSize({ width: 1280, height: 900 });

    // Before first paint after a reload: boot.js sets it, so the colours never flash.
    await page.reload();
    assert.equal(await page.evaluate(() => document.documentElement.dataset.palette), 'mono');
    assert.equal(await page.evaluate(() => localStorage.getItem('fundus:palette')), 'mono');

    // And back.
    await openGeneral(t, 1280);
    await sheet(page).getByRole('radio', { name: 'Shelf colours' }).click();
    await page.waitForFunction(() => document.documentElement.dataset.palette === undefined);
    assert.equal(await page.evaluate(() => localStorage.getItem('fundus:palette')), null);
  },

  'a tool page: its shelf on a label, its plate in the shelf colour': async (t) => {
    const { page, assert } = t;
    await page.emulateMedia({ colorScheme: 'light' });
    await page.setViewportSize({ width: 390, height: 844 });
    await t.open('/shrink-a-photo');
    await page.locator('.specimen svg .o').first().waitFor();
    const [shelf, plate, ink] = await page.evaluate(() => [
      getComputedStyle(document.querySelector('.crumbs .shelf')).backgroundColor,
      getComputedStyle(document.querySelector('.specimen svg .o')).stroke,
      getComputedStyle(document.body).color,
    ]);
    assert.notEqual(shelf, 'rgba(0, 0, 0, 0)', 'the shelf on its label');
    assert.notEqual(plate, ink, 'the plate drawn in the shelf colour');
    assert.deepEqual(await t.audit(), [], 'fits at 390 px');
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `test-results/palette-tool${t.engine === 'webkit' ? '-webkit' : ''}.png` });
  },
};
