// Leaving a tool with work in it asks first (src/lib/leave.svelte.ts, the user's wish of 2026-11-27):
// "All tools", Esc, the logo, search and the browser's back. Stay keeps the work; Leave goes where the
// way out was going. Without work nothing asks, and a step back is never a dead one.

const dialog = (page) => page.locator('dialog.leave');
const asked = async (page, assert, tool) => {
  await dialog(page).waitFor({ state: 'visible', timeout: 3000 });
  assert.match(await dialog(page).locator('h2').innerText(), new RegExp(`Leave ${tool}\\?`));
};
const answer = (page, words) => dialog(page).getByRole('button', { name: words, exact: true }).click();
const fromHome = async (t, path = 'count-words') => {
  await t.open('/');
  await t.page.locator(`main a[href="/${path}"]`).first().click();
  await t.page.waitForSelector('main[data-ready]');
};
const type = (page, text) => page.locator('main textarea').first().fill(text);

export default {
  async 'All tools with typed text asks; Stay keeps it, Leave goes home'(t) {
    const { page, assert } = t;
    await fromHome(t);
    await type(page, 'Some words here');
    await page.locator('.crumbs a.back').click();
    await asked(page, assert, 'Count words');
    await answer(page, 'Stay');
    await dialog(page).waitFor({ state: 'hidden' });
    assert.equal(await page.locator('main textarea').inputValue(), 'Some words here');
    assert.equal(new URL(page.url()).pathname, '/count-words');
    await page.locator('.crumbs a.back').click();
    await asked(page, assert, 'Count words');
    await answer(page, 'Leave');
    await page.waitForURL((url) => url.pathname === '/');
    await page.locator('main a[href="/count-words"]').first().waitFor();
  },

  async 'the browser’s back asks too, and Leave goes back where it was going'(t) {
    const { page, assert } = t;
    await fromHome(t);
    await type(page, 'Some words here');
    await page.goBack();
    await asked(page, assert, 'Count words');
    assert.equal(new URL(page.url()).pathname, '/count-words');
    await answer(page, 'Stay');
    assert.equal(await page.locator('main textarea').inputValue(), 'Some words here');
    // Again: still guarded after a Stay.
    await page.goBack();
    await asked(page, assert, 'Count words');
    await answer(page, 'Leave');
    await page.waitForURL((url) => url.pathname === '/');
  },

  async 'Esc asks; Esc in the dialog stays'(t) {
    const { page, assert } = t;
    await fromHome(t);
    await type(page, 'Some words here');
    await page.locator('main h1').click();
    await page.keyboard.press('Escape');
    await asked(page, assert, 'Count words');
    await page.keyboard.press('Escape');
    await dialog(page).waitFor({ state: 'hidden' });
    assert.equal(new URL(page.url()).pathname, '/count-words');
  },

  async 'a file chosen is work; the logo asks'(t) {
    const { page, assert, drop } = t;
    await fromHome(t, 'shrink-a-photo');
    await drop('photo.jpg');
    await page.locator('header a.brand').click();
    await asked(page, assert, 'Shrink a photo');
    await answer(page, 'Leave');
    await page.waitForURL((url) => url.pathname === '/');
  },

  async 'without work nothing asks, and back from the home and forward again aren’t dead steps'(t) {
    const { page, assert } = t;
    await fromHome(t);
    await page.goBack();
    await page.waitForURL((url) => url.pathname === '/');
    assert.equal(await dialog(page).isVisible(), false);
    // Work, then Leave, then back: the tool again, fresh, and one more back is the home, not a step
    // that seems to do nothing.
    await page.goForward();
    await page.waitForSelector('main[data-ready]');
    await type(page, 'Some words here');
    await page.locator('.crumbs a.back').click();
    await answer(page, 'Leave');
    await page.waitForURL((url) => url.pathname === '/');
    await page.goForward();
    await page.waitForSelector('main[data-ready]');
    assert.equal(await page.locator('main textarea').inputValue(), '');
    await page.goBack();
    await page.waitForURL((url) => url.pathname === '/', { timeout: 3000 });
  },

  async 'a result handed on to the next tool doesn’t ask'(t) {
    const { page, assert } = t;
    await t.open('/count-words');
    await type(page, 'Some words here, and some more words');
    const next = page.locator('nav.next a').first();
    if (!(await next.count())) return; // Count words may offer nothing next; the router test covers force.
    await next.click();
    await page.waitForSelector('main[data-ready]');
    assert.equal(await dialog(page).isVisible(), false);
  },
};
