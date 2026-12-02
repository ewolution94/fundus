// Shelf colours (plans/fundus/colour.html, idea A, the user's pick 2026-12-02): each shelf's article
// numbers on a label in its own colour, its figures drawn in it, its rule under the heading; the
// words on every label at 4.5:1 or more in light and dark. Settings → General → Colours turns it to
// Monochrome, the look from before: no label grounds, ink figures, on this device, before first
// paint after a reload. The register marks its chip with a straight yellow box (the user, the same
// day: the slanted stroke broke across the computer's register).

const sheet = (page) => page.locator('ewo-sheet.settings');

/** Contrast of the words on each visible shelf label against its ground, from what the page paints. */
const labels = (page) =>
  page.evaluate(() => {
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
    return [...document.querySelectorAll('.row[data-shelf] .no, .sec[data-shelf] > .h code')]
      .filter((el) => el.getBoundingClientRect().height)
      .map((el) => {
        const s = getComputedStyle(el);
        const ground = s.backgroundColor;
        return { shelf: el.closest('[data-shelf]').dataset.shelf, ground, ratio: ground === 'rgba(0, 0, 0, 0)' ? 0 : ratio(rgb(s.color), rgb(ground)) };
      });
  });

const openGeneral = async (t, width) => {
  await t.page.setViewportSize({ width, height: width < 720 ? 844 : 900 });
  await t.page.keyboard.press(',');
  await sheet(t.page).locator(width < 720 ? '.sections' : '[role=tablist]').waitFor();
  await t.page.waitForTimeout(400);
  if (width < 720) {
    await sheet(t.page).locator('.sections .go', { hasText: 'General' }).click();
    await t.page.waitForTimeout(400);
  }
};

export default {
  'shelf colours by default: every shelf its own label, readable in light and dark': async (t) => {
    const { page, assert } = t;
    await page.setViewportSize({ width: 1280, height: 900 });
    for (const scheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: scheme });
      await t.open('/');
      assert.equal(await page.evaluate(() => document.documentElement.dataset.palette), undefined, 'colour is the default');
      const all = await labels(page);
      assert.ok(all.length > 40, `${all.length} labels on the home`);
      for (const l of all) assert.ok(l.ratio >= 4.5, `${l.shelf} in ${scheme}: ${l.ratio.toFixed(2)}:1 on ${l.ground}`);
      const grounds = new Map(all.map((l) => [l.shelf, l.ground]));
      assert.equal(new Set(grounds.values()).size, grounds.size, `one colour per shelf in ${scheme}: ${[...grounds].join(', ')}`);
      // A figure drawn in its shelf's colour, not in ink.
      const [fig, ink] = await page.evaluate(() => [getComputedStyle(document.querySelector('.row[data-shelf="photo"] .fig')).color, getComputedStyle(document.body).color]);
      assert.notEqual(fig, ink, 'the figure takes its shelf colour');
    }
    await page.screenshot({ path: `test-results/palette-colour-dark${t.engine === 'webkit' ? '-webkit' : ''}.png` });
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
    for (const l of await labels(page)) assert.equal(l.ground, 'rgba(0, 0, 0, 0)', `${l.shelf}: no label in monochrome`);
    const [fig, ink2] = await page.evaluate(() => [getComputedStyle(document.querySelector('.row[data-shelf="photo"] .fig')).color, getComputedStyle(document.querySelector('.row .no')).color]);
    assert.notEqual(fig, ink2);
    assert.equal(fig, await page.evaluate(() => getComputedStyle(document.body).color), 'figures in ink again');

    // The phone's list of sections says so, short.
    await openGeneral(t, 390);
    await page.keyboard.press('Escape');
    await sheet(page).locator('.sections').waitFor();
    assert.equal(await sheet(page).locator('.sections .go', { hasText: 'General' }).locator('.sum').innerText(), 'English · Default · Mono');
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
