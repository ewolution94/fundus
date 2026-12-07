// The settings sheet, sections a page each (the user's pick, 2026-11-27). On a computer two panes in
// a wider card, the sections as tabs, General first, one height for all; on a phone the list with
// each section's values in short, a page per section with a way back, Esc back to the list and then
// closed; a short slide between them, none under reduced motion. Every setting still works. Each
// page folds its tools into one "Used by" line; each number names its tool on hover, from the
// keyboard, on a tap and on a longer press; a long list waits behind "+n"; German; 390 and 1280 px.

import { TOOLS } from '../../shared/catalog.mjs';

const sheet = (page) => page.locator('ewo-sheet.settings');
const dialogBox = (page) => page.evaluate(() => document.querySelector('ewo-sheet.settings').shadowRoot.querySelector('dialog').getBoundingClientRect().toJSON());
const isOpen = (page) => page.evaluate(() => document.querySelector('ewo-sheet.settings').shadowRoot.querySelector('dialog').open);
// Folio's <ewo-settings-sections> draws the list, the tabs and the pane in its shadow root (since
// 2026-12-07); the sections themselves stay in the page, only the chosen one rendered.
const sections = (page) => page.locator('ewo-settings-sections');
/** The section shown, in the page. */
const shown = (page) => page.locator('ewo-settings-sections > section:visible');
/** What has the focus, through the shadow roots: its tag, text, key and ring. */
const focused = (page) =>
  page.evaluate(() => {
    let el = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    return { tag: el?.tagName, text: el?.textContent, key: el?.dataset?.key, ring: el?.matches(':focus-visible') };
  });

/** Opens the sheet at a width: the tabs on a computer, the list on a phone. */
const openSettings = async (t, width = 1280) => {
  await t.page.setViewportSize({ width, height: width < 720 ? 844 : 900 });
  await t.open('/');
  await t.page.keyboard.press(',');
  await sheet(t.page).locator(width < 720 ? '[part=rows]' : '[role=tablist]').waitFor();
  // Past the sheet's own rise.
  await t.page.waitForTimeout(400);
};
const tab = (page, name) => page.getByRole('tab', { name, exact: true });
/** On a computer: a section's tab, and its "Used by" opened if asked. */
const section = async (page, name, { used = false } = {}) => {
  await tab(page, name).click();
  await sections(page).locator('[part=pane-heading]', { hasText: name }).waitFor();
  if (used) await shown(page).locator('.fold').click();
};
/** On a phone: a section's row in the list. */
const row = (page, name) => sections(page).locator('[part=row]', { has: page.locator('[part=name]', { hasText: new RegExp(`^${name}$`) }) });
const tip = (page) => page.locator('.tip');
// A setting's line in an opened "Used by", by the setting's words.
const line = (page, words) => page.locator('.uses dl > div', { has: page.locator('dt', { hasText: words }) });
const touch = (el, type) => el.dispatchEvent(type, { pointerType: 'touch', isPrimary: true, bubbles: true });
const suffix = (t) => (t.engine === 'webkit' ? '-webkit' : '');
/** The screen as it is (the sheet is fixed, so not the whole page): test-results/settings-<name>[-dark][-webkit].png. */
const snap = async (t, name) => {
  const dark = await t.page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches);
  await t.page.waitForTimeout(250);
  await t.page.screenshot({ path: `test-results/settings-${name}${dark ? '-dark' : ''}${suffix(t)}.png` });
};

export default {
  'a computer: two panes in a wider card, General first, one height for every section': async (t) => {
    const { page, assert } = t;
    await openSettings(t);
    const box = await dialogBox(page);
    assert.equal(Math.round(box.width), 720, 'the wide card');
    assert.equal(await tab(page, 'General').getAttribute('aria-selected'), 'true');
    await shown(page).locator('ewo-settings-basics').waitFor();
    assert.equal(await page.getByRole('tabpanel').getAttribute('aria-labelledby'), 'sections-tab-0', 'the tabpanel named by the General tab');
    // The privacy line and the licences under both panes.
    await sheet(page).locator('[slot=footer]', { hasText: 'Nothing you put into a tool leaves this device.' }).waitFor();
    assert.equal(await sheet(page).getByRole('link', { name: 'Licences' }).getAttribute('href'), '/licences');
    await snap(t, 'computer-general');

    const names = await page.getByRole('tab').allInnerTexts();
    assert.deepEqual(names, ['General', 'Photos', 'Paper & numbers', 'Files', 'Shelves', 'Downloads', 'Memory', 'Keys']);
    const heights = new Set();
    const tops = new Set();
    for (const name of names) {
      await section(page, name);
      assert.equal(await tab(page, name).getAttribute('aria-selected'), 'true');
      assert.equal(await page.locator('[role=tab][aria-selected=true]').count(), 1, 'one marked');
      await page.waitForTimeout(220);
      const b = await dialogBox(page);
      heights.add(Math.round(b.height));
      tops.add(Math.round((await tab(page, 'General').boundingBox()).y));
      // Nothing scrolls sideways, and the sheet's own scroller has nothing to scroll: the pane does.
      const [wide, tall] = await page.evaluate(() => {
        const body = document.querySelector('ewo-sheet.settings').shadowRoot.querySelector('[part=body]');
        return [body.scrollWidth - body.clientWidth, body.scrollHeight - body.clientHeight];
      });
      assert.equal(wide, 0, `${name}: nothing sideways`);
      assert.equal(tall, 0, `${name}: the card doesn't scroll, the pane does`);
    }
    assert.equal(heights.size, 1, `one height: ${[...heights]}`);
    assert.equal(tops.size, 1, 'the tabs stay put');
    await section(page, 'Photos', { used: true });
    await snap(t, 'computer-photos');
    await section(page, 'Paper & numbers');
    await snap(t, 'computer-paper');
  },

  'a computer: the tabs take Up, Down, Home and End; Esc closes': async (t) => {
    const { page, assert } = t;
    await openSettings(t);
    await tab(page, 'General').focus();
    await page.keyboard.press('ArrowDown');
    assert.equal(await tab(page, 'Photos').getAttribute('aria-selected'), 'true');
    assert.equal((await focused(page)).text, 'Photos', 'the focus on the Photos tab');
    await page.getByRole('radiogroup', { name: 'Photo format' }).waitFor();
    await page.keyboard.press('End');
    assert.equal(await tab(page, 'Keys').getAttribute('aria-selected'), 'true');
    await page.keyboard.press('ArrowDown');
    assert.equal(await tab(page, 'General').getAttribute('aria-selected'), 'true', 'round to the top');
    await page.keyboard.press('ArrowUp');
    assert.equal(await tab(page, 'Keys').getAttribute('aria-selected'), 'true');
    await page.keyboard.press('Home');
    assert.equal(await tab(page, 'General').getAttribute('aria-selected'), 'true');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('ewo-sheet.settings').shadowRoot.querySelector('dialog').open);
    // Opened again: General again.
    await page.keyboard.press(',');
    await tab(page, 'General').waitFor();
    assert.equal(await tab(page, 'General').getAttribute('aria-selected'), 'true');
  },

  'a phone: the list with values in short, a page, back, Esc': async (t) => {
    const { page, assert } = t;
    await openSettings(t, 390);
    assert.equal(await page.getByRole('tab').count(), 0, 'no tabs on a phone');
    const rows = sections(page).locator('[part=row]');
    assert.equal(await rows.count(), 8);
    assert.equal(await row(page, 'General').locator('[part=summary]').innerText(), 'English · Default');
    assert.equal(await row(page, 'Photos').locator('[part=summary]').innerText(), 'Same · Good · 2 MB');
    assert.equal(await row(page, 'Downloads').locator('[part=summary]').innerText(), 'None');
    // Read out as the section's name, with its values as the description.
    assert.equal(await row(page, 'Photos').getAttribute('aria-label'), 'Photos');
    const described = await row(page, 'Photos').getAttribute('aria-describedby');
    assert.equal(await sections(page).locator(`#${described}`).innerText(), 'Same · Good · 2 MB');
    await sheet(page).locator('.privacy', { hasText: 'Nothing you put into a tool leaves this device.' }).getByRole('link', { name: 'Licences' }).waitFor();
    const listHeight = (await dialogBox(page)).height;
    await snap(t, 'phone-list');

    await row(page, 'Photos').click();
    const h2 = sheet(page).locator('h2:visible');
    assert.equal(await h2.innerText(), 'Photos');
    assert.equal((await focused(page)).tag, 'H2', 'the focus on the page heading');
    assert.equal(await sections(page).locator('[part=rows]').isVisible(), false);
    await page.waitForTimeout(250);
    assert.equal(Math.round((await dialogBox(page)).height), Math.round(listHeight), 'the sheet keeps its height');
    await snap(t, 'phone-photos');
    await t.choose('Photo format', 'PNG');
    await shown(page).locator('.fold').click();
    await snap(t, 'phone-photos-used');

    // The way back: the list, its line saying the change, the focus on the row it came from.
    await sheet(page).getByRole('button', { name: 'Back to all settings' }).click();
    await sections(page).locator('[part=rows]').waitFor();
    assert.equal(await row(page, 'Photos').locator('[part=summary]').innerText(), 'PNG · Good · 2 MB');
    assert.equal((await focused(page)).key, 'photos');
    assert.equal((await focused(page)).ring, false, 'no ring after a click');

    // Esc on a page: the list; Esc on the list: closed.
    await row(page, 'Memory').click();
    assert.equal(await h2.innerText(), 'Memory');
    await page.waitForTimeout(250);
    assert.equal(Math.round((await dialogBox(page)).height), Math.round(listHeight), 'a short page too');
    await page.keyboard.press('Escape');
    await sections(page).locator('[part=rows]').waitFor();
    assert.ok(await isOpen(page), 'still open');
    assert.equal((await focused(page)).key, 'memory');
    assert.equal((await focused(page)).ring, true, 'a ring after a key');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('ewo-sheet.settings').shadowRoot.querySelector('dialog').open);
    // Opened again: the list.
    await page.keyboard.press(',');
    await sections(page).locator('[part=rows]').waitFor();
  },

  'a phone: every page fits, in both languages': async (t) => {
    const { page, assert } = t;
    for (const lang of ['en', 'de']) {
      await page.addInitScript((l) => localStorage.setItem('fundus:prefs', JSON.stringify({ language: l })), lang);
      await openSettings(t, 390);
      const count = await sections(page).locator('[part=row]').count();
      for (let i = 0; i < count; i++) {
        await sections(page).locator('[part=row]').nth(i).click();
        await sheet(page).locator('h2:visible').waitFor();
        if (await shown(page).locator('.fold').count()) await shown(page).locator('.fold').click();
        await page.waitForTimeout(250);
        const problems = await page.evaluate(() => {
          const host = document.querySelector('ewo-sheet.settings');
          const dialog = host.shadowRoot.querySelector('dialog').getBoundingClientRect();
          const body = host.shadowRoot.querySelector('[part=body]');
          const out = [];
          if (body.scrollWidth > body.clientWidth) out.push(`the sheet scrolls sideways by ${body.scrollWidth - body.clientWidth} px`);
          if (document.documentElement.scrollWidth > innerWidth) out.push('the page is wider than the screen');
          for (const el of host.querySelectorAll('*')) {
            const r = el.getBoundingClientRect();
            if (r.width && (r.right > dialog.right + 0.5 || r.left < dialog.left - 0.5)) out.push(`${el.tagName.toLowerCase()}.${el.className} “${el.textContent.trim().slice(0, 24)}” sticks out`);
          }
          return out;
        });
        assert.deepEqual(problems, [], `${lang}, page ${i + 1}`);
        if (lang === 'de' && i === 2) await snap(t, 'phone-paper-de');
        await page.keyboard.press('Escape');
        await sections(page).locator('[part=rows]').waitFor();
      }
      // The list's lines never run over the name, and as things start, none is cut short.
      const [overlap, cut] = await page.evaluate(() => {
        const rows = [...document.querySelector('ewo-settings-sections').shadowRoot.querySelectorAll('[part=row]')];
        return [
          rows.filter((go) => go.querySelector('[part=name]').getBoundingClientRect().right > go.querySelector('[part=summary]').getBoundingClientRect().left + 0.5).length,
          rows.map((go) => go.querySelector('[part=summary]')).filter((sum) => sum.scrollWidth > sum.clientWidth).map((sum) => sum.textContent),
        ];
      });
      assert.equal(overlap, 0);
      assert.deepEqual(cut, [], `${lang}: lines cut short`);
      if (lang === 'de') await snap(t, 'phone-list-de');
    }
  },

  'the slide between list and page, none under reduced motion': async (t) => {
    const { page, assert } = t;
    const animation = (selector) => page.evaluate((s) => getComputedStyle(document.querySelector('ewo-settings-sections').shadowRoot.querySelector(s)).animationName, selector);
    await openSettings(t, 390);
    assert.equal(await animation('.sections-view'), 'none', 'the first view stays still while the sheet rises');
    await row(page, 'Files').click();
    assert.match(await animation('.sections-view'), /slide-in/);
    await sheet(page).getByRole('button', { name: 'Back to all settings' }).click();
    assert.match(await animation('.sections-view'), /slide-back/);
    await page.setViewportSize({ width: 1280, height: 900 });
    await section(page, 'Files');
    assert.match(await animation('.sections-pane'), /slide-in/);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await section(page, 'Memory');
    assert.equal(await animation('.sections-pane'), 'none');
    await page.setViewportSize({ width: 390, height: 844 });
    await sheet(page).getByRole('button', { name: 'Back to all settings' }).click();
    await row(page, 'Photos').click();
    assert.equal(await animation('.sections-view'), 'none');
  },

  'every setting still works': async (t) => {
    const { page, assert, choose, check } = t;
    await openSettings(t);
    await section(page, 'Photos');
    await choose('Photo format', 'WebP');
    await choose('Photo quality', 'Best');
    await check('Remove location when saving', false);
    await choose('Size target', '5 MB');
    await section(page, 'Paper & numbers');
    await choose('Page size', 'Letter');
    await choose('Units', 'Imperial');
    await choose('Decimal mark', 'Comma 1.234,5');
    await choose('Week', 'Sunday, US weeks');
    await page.getByLabel('Home time zone').selectOption('Asia/Tokyo');
    await section(page, 'Files');
    await choose('File names', 'Keep the name');
    await choose('Many files', '10');
    await choose('Password words', 'German');
    await choose('CSV separator', 'Semicolon ;');
    await section(page, 'Shelves');
    await choose('Opening view', 'Wall');
    await check('Developer tools', true);
    const kept = await page.evaluate(() => [JSON.parse(localStorage.getItem('fundus:shared')), JSON.parse(localStorage.getItem('fundus:prefs'))]);
    assert.deepEqual(kept[0], {
      photoFormat: 'webp',
      quality: 95,
      stripLocation: false,
      sizeTarget: 5,
      pageSize: 'letter',
      units: 'imperial',
      decimal: 'comma',
      week: 'us',
      homeZone: 'Asia/Tokyo',
      names: 'same',
      zipFrom: 10,
      passwordWords: 'de',
      csv: 'semicolon',
      dev: true,
    });
    assert.equal(kept[1].view, 'wall');
    // On a phone the section chosen stays open; back on the list, its lines say it all.
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await sheet(page).locator('h2:visible').innerText(), 'Shelves');
    await sheet(page).getByRole('button', { name: 'Back to all settings' }).click();
    await sections(page).locator('[part=rows]').waitFor();
    assert.equal(await row(page, 'Photos').locator('[part=summary]').innerText(), 'WebP · Best · 5 MB');
    assert.equal(await row(page, 'Paper & numbers').locator('[part=summary]').innerText(), 'Letter · in · 1.234,5');
    assert.equal(await row(page, 'Files').locator('[part=summary]').innerText(), 'Same name · ZIP from 10 · CSV ;');
    assert.equal(await row(page, 'Shelves').locator('[part=summary]').innerText(), `Wall · ${TOOLS.length} tools`);
    await page.setViewportSize({ width: 1280, height: 900 });
    // Memory forgets; Downloads has none yet.
    await section(page, 'Memory');
    await page.getByRole('button', { name: 'Forget every tool’s last options' }).click();
    await t.sees('Forgotten');
    await section(page, 'Downloads');
    await t.sees('Nothing yet');
  },

  'Used by: one line a page, opened to each setting’s tools': async (t) => {
    const { page, assert } = t;
    await openSettings(t);
    assert.equal(await shown(page).locator('.fold').count(), 0, 'General reaches no tools by number');
    await section(page, 'Photos');
    const fold = shown(page).locator('.fold');
    assert.match(await fold.innerText(), /^Used by \d+ tools$/);
    assert.equal(await fold.getAttribute('aria-expanded'), 'false');
    assert.equal(await shown(page).locator('.uses dl').count(), 0, 'folded');
    await fold.click();
    assert.equal(await fold.getAttribute('aria-expanded'), 'true');
    assert.deepEqual(await shown(page).locator('.uses dt').allInnerTexts(), ['Photo format', 'Photo quality', 'Remove location when saving', 'Size target']);
    // The count is every tool once.
    const ids = new Set();
    for (const div of await shown(page).locator('.uses dl > div').all()) {
      const more = div.locator('.more');
      if (await more.count()) await more.click();
      for (const n of await div.locator('.ref').allInnerTexts()) ids.add(n);
    }
    assert.equal(await fold.innerText(), `Used by ${ids.size} tools`);
    // It stays open from page to page while the sheet is open.
    await section(page, 'Files');
    assert.equal(await shown(page).locator('.fold').getAttribute('aria-expanded'), 'true');
  },

  'hover names the tool': async (t) => {
    const { page, assert } = t;
    await openSettings(t);
    await section(page, 'Photos', { used: true });
    const ref = line(page, 'Photo format').locator('.ref', { hasText: 'F-108' });
    assert.equal(await ref.getAttribute('aria-label'), 'F-108, Meme maker');
    await ref.hover();
    await tip(page).waitFor();
    assert.equal((await tip(page).innerText()).trim(), 'Meme maker');
    // Above the number, centred on it.
    const [a, b] = [await ref.boundingBox(), await tip(page).boundingBox()];
    assert.ok(b.y + b.height <= a.y, 'the name sits above the number');
    assert.ok(Math.abs(b.x + b.width / 2 - (a.x + a.width / 2)) < 2, 'centred');
    // A click with the mouse leaves it as hovering showed it.
    await ref.click();
    assert.equal(await tip(page).count(), 1);
    await page.screenshot({ path: `test-results/settings-hover${suffix(t)}.png` });
    await page.mouse.move(5, 5);
    await tip(page).waitFor({ state: 'detached' });
  },

  'the keyboard shows it, Escape puts it away first': async (t) => {
    const { page, assert } = t;
    await openSettings(t);
    // All by keys (WebKit's Tab skips buttons unless the Mac says so, so the focus is put in place):
    // the tabs' arrows, Enter on the fold, then the number.
    await tab(page, 'General').focus();
    await page.keyboard.press('ArrowDown');
    const fold = shown(page).locator('.fold');
    await fold.focus();
    await page.keyboard.press('Enter');
    assert.equal(await fold.getAttribute('aria-expanded'), 'true');
    const ref = line(page, 'Photo format').locator('.ref').first();
    await ref.focus();
    await tip(page).waitFor();
    assert.equal((await tip(page).innerText()).trim(), 'Convert photos');
    await page.keyboard.press('Escape');
    await tip(page).waitFor({ state: 'detached' });
    assert.ok(await isOpen(page), 'the sheet stays open');
  },

  'a long press names it, and it goes by itself': async (t) => {
    const { page, assert } = t;
    await openSettings(t);
    await section(page, 'Photos', { used: true });
    const ref = line(page, 'Photo format').locator('.ref', { hasText: 'F-103' });
    await touch(ref, 'pointerdown');
    await page.waitForTimeout(200);
    assert.equal(await tip(page).count(), 0, 'not before the hold');
    await page.waitForTimeout(250);
    assert.equal((await tip(page).innerText()).trim(), 'Resize & crop');
    await touch(ref, 'pointerup');
    await ref.dispatchEvent('click');
    assert.equal(await tip(page).count(), 1, 'the click after the hold keeps it');
    await tip(page).waitFor({ state: 'detached', timeout: 4000 });
  },

  'a tap names it, a press elsewhere puts it away': async (t) => {
    const { page, assert } = t;
    await openSettings(t);
    await section(page, 'Photos', { used: true });
    const ref = line(page, 'Photo format').locator('.ref', { hasText: 'F-102' });
    await touch(ref, 'pointerdown');
    await touch(ref, 'pointerup');
    await ref.dispatchEvent('click');
    assert.equal((await tip(page).innerText()).trim(), 'Shrink a photo');
    await line(page, 'Photo format').locator('dt').dispatchEvent('pointerdown', { pointerType: 'touch', bubbles: true });
    await tip(page).waitFor({ state: 'detached' });
  },

  'a long list waits behind +n': async (t) => {
    const { page, assert } = t;
    await openSettings(t);
    await section(page, 'Files', { used: true });
    const names = line(page, 'File names');
    assert.equal(await names.locator('.ref').count(), 6);
    const more = names.locator('.more');
    const n = Number((await more.innerText()).replace('+', ''));
    assert.ok(n > 10);
    await more.click();
    assert.equal(await names.locator('.ref').count(), 6 + n);
    assert.equal(await names.locator('.more').count(), 0);
  },

  'the developer tools are listed, all of them': async (t) => {
    const { page, assert } = t;
    await openSettings(t);
    await section(page, 'Shelves', { used: true });
    const dev = line(page, 'Developer tools');
    await dev.locator('.more').click();
    const last = (await dev.locator('.ref').allInnerTexts()).at(-1);
    assert.equal(last, 'F-918');
  },

  'on a phone the name stays on screen': async (t) => {
    const { page, assert } = t;
    await openSettings(t, 390);
    await row(page, 'Photos').click();
    await shown(page).locator('.fold').click();
    // The last number on a line near the right edge: its name is pulled back inside.
    const ref = line(page, 'Photo format').locator('.ref').last();
    await ref.scrollIntoViewIfNeeded();
    await touch(ref, 'pointerdown');
    await touch(ref, 'pointerup');
    await ref.dispatchEvent('click');
    const b = await tip(page).boundingBox();
    assert.ok(b.x >= 8 && b.x + b.width <= 390 - 8, `inside: ${b.x}–${b.x + b.width}`);
    await page.screenshot({ path: `test-results/settings-phone${suffix(t)}.png` });
  },

  'German': async (t) => {
    const { page, assert } = t;
    await page.addInitScript(() => localStorage.setItem('fundus:prefs', JSON.stringify({ language: 'de' })));
    await openSettings(t);
    assert.deepEqual(await page.getByRole('tab').allInnerTexts(), ['Allgemein', 'Fotos', 'Papier & Zahlen', 'Dateien', 'Regale', 'Downloads', 'Gedächtnis', 'Tasten']);
    assert.equal(await page.getByRole('tablist').getAttribute('aria-label'), 'Bereiche');
    await section(page, 'Fotos', { used: true });
    assert.match(await shown(page).locator('.fold').innerText(), /^Genutzt von \d+ Werkzeugen$/);
    const ref = line(page, 'Fotoformat').locator('.ref', { hasText: 'F-108' });
    assert.equal(await ref.getAttribute('aria-label'), 'F-108, Meme machen');
    await ref.hover();
    assert.equal((await tip(page).innerText()).trim(), 'Meme machen');
    await page.mouse.move(5, 5);
    await snap(t, 'computer-photos-de');
    // On a phone, the page with its way back, then the list.
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await sheet(page).locator('h2:visible').innerText(), 'Fotos');
    await sheet(page).getByRole('button', { name: 'Zurück zu allen Einstellungen' }).click();
    assert.equal(await row(page, 'Allgemein').locator('[part=summary]').innerText(), 'Deutsch · Standard');
    assert.equal(await row(page, 'Dateien').locator('[part=summary]').innerText(), '-small · ZIP ab 5 · CSV ;');
    assert.equal(await row(page, 'Gedächtnis').locator('[part=summary]').innerText(), '0 angeheftet · 0 kürzlich');
  },
};
