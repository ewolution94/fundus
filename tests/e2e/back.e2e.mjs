// The way back from a tool (the user's pick D, 2026-11-04): "All tools" starts the crumbs on every page
// but the home (with Esc on a computer); on a phone, once it has scrolled under the header, a button at
// the bottom left takes over. Back to where the home was left when it's the page behind, to the home's
// top when the tool came from a link; Esc and the browser's back do the same. The shelf in the crumbs
// opens the home on its chip. German.

const back = (page) => page.locator('.crumbs a.back');
const thumb = (page) => page.locator('a.thumb');
/** What it says, as written (the crumbs set it in capitals), the hidden Esc left out. */
const words = (page) => back(page).evaluate((a) => [...a.children].filter((c) => c.checkVisibility()).map((c) => c.textContent.trim()).filter(Boolean).join(' '));
const shown = (page) => thumb(page).evaluate((a) => getComputedStyle(a).visibility === 'visible');
const until = (page, visible, what) =>
  page.waitForFunction((v) => getComputedStyle(document.querySelector('a.thumb')).visibility === (v ? 'visible' : 'hidden'), visible, { timeout: 3000 }).catch(() => {
    throw new Error(`the button should be ${visible ? 'shown' : 'hidden'} ${what}`);
  });

/** Opens the home on the wall, scrolled well down to a tool, then that tool; where the home was left. */
const fromTheWall = async (t) => {
  const { page, assert } = t;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem('fundus:prefs', JSON.stringify({ language: 'en', view: 'wall' })));
  await t.open('/');
  return open(page, assert);
};
const open = async (page, assert) => {
  const clean = page.locator('[data-drawer="clean"]');
  await clean.scrollIntoViewIfNeeded();
  const y = await page.evaluate(() => scrollY);
  assert.ok(y > 600, `well down the wall: ${y}`);
  await clean.click();
  await page.waitForSelector('main[data-ready]');
  return y;
};
const atHome = async (page, y) => {
  await page.locator('[data-drawer]').first().waitFor();
  await page.waitForFunction((y) => Math.abs(scrollY - y) <= 1, y, { timeout: 2000 }).catch(async () => {
    throw new Error(`back on the home at ${await page.evaluate(() => scrollY)}, not ${y}`);
  });
};
/** Makes the page long enough to scroll the crumbs away, and scrolls them under the header. */
const scrollDown = async (page) => {
  await page.evaluate(() => {
    document.querySelector('main').style.paddingBottom = '1600px';
    scrollTo({ top: 700, behavior: 'instant' });
  });
};

export default {
  'a phone: "All tools" starts the crumbs, and the thumb button takes over further down': async (t) => {
    const { page, assert } = t;
    const y = await fromTheWall(t);
    const length = await page.evaluate(() => history.length);
    assert.equal(await page.locator('header.top a.back').count(), 0, 'none in the header');
    const crumb = await back(page).boundingBox();
    assert.ok(crumb.x <= 17 && crumb.height >= 32, `at the gutter, 32 px tall: ${JSON.stringify(crumb)}`);
    assert.equal(await words(page), 'All tools', 'no Esc on a phone');
    assert.equal(await shown(page), false, 'no button while the crumb is in sight');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390, 'nothing sideways');
    await page.screenshot({ path: 'test-results/back-phone.png' });

    await scrollDown(page);
    await page.waitForFunction(() => getComputedStyle(document.querySelector('a.thumb')).visibility === 'visible');
    await page.waitForTimeout(250);
    const box = await thumb(page).boundingBox();
    assert.deepEqual([box.x, 844 - box.y - box.height, box.width, box.height], [16, 16, 54, 54], 'a 54 px square at the bottom left');
    assert.equal(await thumb(page).getAttribute('aria-label'), 'All tools');
    await page.screenshot({ path: 'test-results/back-thumb.png' });

    // Back up, it steps aside again.
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForFunction(() => getComputedStyle(document.querySelector('a.thumb')).visibility === 'hidden');
    await scrollDown(page);
    await page.waitForFunction(() => getComputedStyle(document.querySelector('a.thumb')).visibility === 'visible');
    await thumb(page).click();
    await atHome(page, y);
    assert.equal(await page.evaluate(() => history.length), length, 'a step back, not a new page');
    assert.equal(await thumb(page).count(), 0, 'none on the home');
  },

  'the thumb button steps aside while a text field has the keyboard': async (t) => {
    const { page, assert } = t;
    await page.setViewportSize({ width: 390, height: 844 });
    await t.open('/count-words');
    await scrollDown(page);
    await until(page, true, 'far down');
    // Without scrolling to it: that would bring the crumb back into sight (in WebKit a moment later).
    await page.evaluate(() => document.querySelector('textarea').focus({ preventScroll: true }));
    await page.waitForTimeout(300);
    assert.equal(await shown(page), false, 'hidden while typing, far down');
    await page.locator('textarea').first().blur();
    await until(page, true, 'once the field lets go');
  },

  // The user's pick A, 2026-11-30: the button sat on the Save bar's left end in every tool with one.
  'a bar at the thumb starts right of the button where they meet, and is whole again higher up': async (t) => {
    const { page, assert } = t;
    await page.setViewportSize({ width: 390, height: 844 });
    await t.open('/yaml-to-json');
    await t.fill('YAML', 'name: Fundus\ntools: 80\nshelves: [photos, pdfs, text, numbers, time, sound, video, device]\n');
    await page.locator('.save:not([disabled])').waitFor();
    await page.evaluate(() => document.activeElement?.blur());
    const boxes = () =>
      page.evaluate(() => {
        const r = (el) => el.getBoundingClientRect().toJSON();
        const button = document.querySelector('a.thumb');
        return { bar: r(document.querySelector('.save')), button: r(button), shown: getComputedStyle(button).visibility === 'visible', docked: document.querySelector('.save').hasAttribute('data-docked') };
      });
    const apart = (b, what) => assert.ok(!b.shown || b.bar.bottom <= b.button.top || b.bar.left >= b.button.right, `${what}: the bar ${JSON.stringify(b.bar)} on the button ${JSON.stringify(b.button)}`);

    // At the top the bar waits at the bottom of the screen, whole: no button while the crumb shows.
    let b = await boxes();
    assert.equal(await shown(page), false, 'no button yet');
    assert.ok(Math.abs(b.bar.bottom - 828) <= 1 && Math.abs(b.bar.width - 358) <= 1, `at the bottom, whole: ${JSON.stringify(b.bar)}`);

    // Further down, still stuck: beside the button, on its line.
    await page.evaluate(() => scrollTo({ top: 300, behavior: 'instant' }));
    await until(page, true, 'scrolled down');
    await page.waitForTimeout(300);
    b = await boxes();
    assert.ok(b.docked, 'docked');
    apart(b, 'stuck');
    assert.ok(Math.abs(b.bar.bottom - b.button.bottom) <= 1 && Math.abs(b.bar.height - b.button.height) <= 1, `one line: ${JSON.stringify(b)}`);
    assert.ok(Math.abs(b.bar.left - (b.button.right + 8)) <= 1 && Math.abs(b.bar.right - 374) <= 1, `8 px apart, to the gutter: ${JSON.stringify(b.bar)}`);
    await page.screenshot({ path: 'test-results/back-dock.png' });

    // In its place higher up: the whole width; on the way there it never runs over the button.
    await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
    await page.waitForTimeout(300);
    b = await boxes();
    assert.ok(!b.docked && Math.abs(b.bar.width - 358) <= 1, `whole again: ${JSON.stringify(b.bar)}`);
    for (let up = 0; up <= 400; up += 25) {
      await page.evaluate((up) => scrollTo({ top: document.documentElement.scrollHeight - innerHeight - up, behavior: 'instant' }), up);
      await page.waitForTimeout(250);
      apart(await boxes(), `${up} px up from the end`);
    }

    // A computer has no button: the bar keeps its column.
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.waitForTimeout(250);
    assert.equal(await page.locator('.save').evaluate((el) => getComputedStyle(el).marginLeft), '0px', 'no lane on a computer');
  },

  "Esc and the browser's back come back to the same place": async (t) => {
    const { page, assert } = t;
    let y = await fromTheWall(t);
    await page.keyboard.press('Escape');
    await atHome(page, y);
    y = await open(page, assert);
    await page.goBack();
    await atHome(page, y);
  },

  'a tool opened from a link goes to the home, from its top': async (t) => {
    const { page, assert } = t;
    await t.open('/count-words');
    await back(page).click();
    await page.locator('a.row').first().waitFor();
    assert.ok(page.url().endsWith('/'));
    assert.equal(await page.evaluate(() => scrollY), 0);
  },

  'the shelf opens the home on its chip': async (t) => {
    const { page, assert } = t;
    await t.open('/count-words');
    await page.locator('.crumbs a.shelf').click();
    await page.locator('a.row').first().waitFor();
    assert.ok(page.url().endsWith('/'));
    const pressed = await page.locator('.chip[aria-pressed="true"]').innerText();
    assert.match(pressed, /Text/);
  },

  'a computer: Esc beside the words, no thumb button': async (t) => {
    const { page, assert } = t;
    await t.open('/count-words');
    assert.equal(await words(page), 'All tools Esc');
    assert.equal(await thumb(page).isVisible(), false);
    await scrollDown(page);
    await page.waitForTimeout(300);
    assert.equal(await thumb(page).isVisible(), false, 'not even far down');
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await page.screenshot({ path: 'test-results/back-desk.png', clip: { x: 0, y: 0, width: 1280, height: 260 } });
    // A modified click opens the home in a new tab, as a link does.
    const [tab] = await Promise.all([page.context().waitForEvent('page'), back(page).click({ modifiers: [process.platform === 'darwin' ? 'Meta' : 'Control'] })]);
    assert.ok(page.url().endsWith('/count-words'), 'this one stays');
    await tab.close();
  },

  'the licences have it too': async (t) => {
    const { page } = t;
    await page.goto(t.base + '/licences');
    await back(page).click();
    await page.locator('a.row').first().waitFor();
  },

  'German': async (t) => {
    const { page, assert } = t;
    await page.addInitScript(() => localStorage.setItem('fundus:prefs', JSON.stringify({ language: 'de' })));
    await t.open('/count-words');
    assert.equal(await thumb(page).getAttribute('aria-label'), 'Alle Werkzeuge');
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await words(page), 'Alle Werkzeuge');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390, 'nothing sideways');
  },
};
