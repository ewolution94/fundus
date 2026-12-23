// The Feedback button in Settings (<ewo-feedback>, Dashboard's script relayed as /_f). Without
// Dashboard, as in these runs, the script is empty and Settings shows its privacy words but no button. With the real
// widget (Dashboard's own build, dist/widget/feedback.js beside this repo, put in for /_f), the row
// is under the list on a phone and in the footer on a computer, the round i tells what happens with
// your data, writing and cancelling sends nothing,
// and Send sends one report, with the words written. The runner fails a test on any POST to /_f
// before t.sending(), so "nothing until Send" is checked request by request.

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WIDGET = path.resolve(root, '../dashboard/dist/widget/feedback.js');

const sheet = (page) => page.locator('ewo-sheet.settings');
const settingsOpen = (page) => page.evaluate(() => document.querySelector('ewo-sheet.settings').shadowRoot.querySelector('dialog').open);
/** The feedback sheet inside the widget, open or not. */
const feedbackOpen = (page) => page.evaluate(() => !!document.querySelector('ewo-feedback')?.shadowRoot.querySelector('ewo-sheet')?.open);

const openSettings = async (t, width) => {
  await t.page.setViewportSize({ width, height: width < 720 ? 844 : 900 });
  await t.page.keyboard.press(',');
  await sheet(t.page).locator(width < 720 ? '[part=rows]' : '[role=tablist]').waitFor();
  await t.page.waitForTimeout(400);
};

/** The page with the real widget as /_f and a stand-in for Dashboard's intake; the reports it got. */
async function withWidget(t) {
  let widget;
  try {
    widget = await readFile(WIDGET, 'utf8');
  } catch {
    throw new Error(`No ${path.relative(root, WIDGET)}: run \`npm run build\` in ../dashboard first.`);
  }
  const reports = [];
  // No service worker here: Playwright's routes don't see what a page under one sends in WebKit (the
  // report went past the stand-in to the real server). Its bypass of /_f is its own matter.
  await t.page.addInitScript(() => {
    navigator.serviceWorker.register = () => new Promise(() => {});
  });
  await t.page.route('**/_f', (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ contentType: 'text/javascript; charset=utf-8', body: widget });
    reports.push(JSON.parse(route.request().postData() ?? '{}'));
    return route.fulfill({ status: 201, contentType: 'application/json', body: '{"ok":true}' });
  });
  await t.open('/');
  // The production page loads /_f itself (lib/feedback.ts); Vite's dev server doesn't.
  if (!t.prod) await t.page.addScriptTag({ url: '/_f' });
  await t.page.waitForFunction(() => customElements.get('ewo-feedback'));
  return reports;
}

export default {
  'without Dashboard: no Feedback button, and the privacy words as plain text, on a phone or a computer': async (t) => {
    const { page, assert } = t;
    await t.open('/');
    await openSettings(t, 390);
    const words = sheet(page).getByText('Nothing you put into a tool leaves this device.');
    const button = sheet(page).getByRole('button', { name: 'Send feedback' });
    await words.waitFor();
    assert.equal(await button.count(), 0);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    await openSettings(t, 1280);
    await words.waitFor();
    assert.equal(await button.count(), 0);
  },

  'a phone: the row under the list; written and cancelled sends nothing, Send sends one report': async (t) => {
    const { page, assert } = t;
    const reports = await withWidget(t);
    await openSettings(t, 390);
    const row = sheet(page).locator('.feedback.row');
    await row.getByText('Found a bug, or have an idea').waitFor();
    // Under the last section, above the links.
    const [list, feedback, links] = await Promise.all(['ewo-settings-sections [part=rows]', '.feedback.row', '[slot=below] .links'].map((s) => sheet(page).locator(s).boundingBox()));
    assert.ok(feedback.y >= list.y + list.height - 1 && links.y >= feedback.y + feedback.height - 1, 'list, feedback, links');
    assert.deepEqual(await t.audit(), [], 'fits at 390 px');

    await row.getByRole('button', { name: 'Send feedback' }).click();
    await page.getByRole('button', { name: 'An idea' }).click();
    await page.getByLabel('What’s your idea?').fill('A shelf for fonts, please.');
    await page.getByLabel('Your name or how to reach you').fill('Tester');
    await page.waitForTimeout(300);
    await page.screenshot({ path: `test-results/feedback-phone${t.engine === 'webkit' ? '-webkit' : ''}.png` });
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.waitForTimeout(400);
    assert.equal(await feedbackOpen(page), false, 'the feedback sheet closed');
    assert.equal(await settingsOpen(page), true, 'Settings stays open');
    assert.equal(reports.length, 0, 'nothing sent on Cancel');

    // Again: the words are kept, and Send sends them, once.
    await row.getByRole('button', { name: 'Send feedback' }).click();
    assert.equal(await page.getByLabel('What’s your idea?').inputValue(), 'A shelf for fonts, please.');
    t.sending();
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await page.getByText('Thank you!').waitFor();
    assert.equal(reports.length, 1);
    assert.equal(reports[0].kind, 'idea');
    assert.equal(reports[0].text, 'A shelf for fonts, please.');
    assert.equal(reports[0].contact, 'Tester');
    assert.equal(reports[0].path, '/');
    // Its Send button says Close now.
    await page.locator('ewo-feedback button.send', { hasText: 'Close' }).click();
    await page.waitForTimeout(400);
    assert.equal(await settingsOpen(page), true, 'Settings stays open after the thanks');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    assert.equal(await settingsOpen(page), false, 'Esc closes Settings as before');
  },

  'the round i: what happens with your data; the i again, a tap beside it or Esc closes it, and Settings stays open': async (t) => {
    const { page, assert } = t;
    await withWidget(t);
    for (const width of [390, 1280]) {
      await openSettings(t, width);
      const info = sheet(page).getByRole('button', { name: 'What happens with your data' });
      const words = [page.getByText('Feedback is sent only when you press Send.'), page.getByText('Nothing you put into a tool leaves this device.')];
      const shown = () => Promise.all(words.map((w) => w.isVisible()));
      const closes = {
        'the i again': () => info.click(),
        'a tap beside it': () => sheet(page).locator('[slot=heading]').first().click({ position: { x: 5, y: 5 } }),
        Esc: () => page.keyboard.press('Escape'),
      };
      assert.deepEqual(await shown(), [false, false], `${width}: folded at first`);
      for (const [how, close] of Object.entries(closes)) {
        await info.click();
        await page.waitForTimeout(150);
        assert.deepEqual(await shown(), [true, true], `${width}, ${how}: open`);
        const tip = await page.locator('ewo-feedback .tip').boundingBox();
        assert.ok(tip.x >= 0 && tip.y >= 0 && tip.x + tip.width <= width, `${width}: inside the window`);
        await page.screenshot({ path: `test-results/feedback-info-${width}${t.engine === 'webkit' ? '-webkit' : ''}.png` });
        await close();
        await page.waitForTimeout(150);
        assert.deepEqual(await shown(), [false, false], `${width}, ${how}: closed`);
        assert.equal(await settingsOpen(page), true, `${width}, ${how}: Settings stays open`);
      }
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
    }
  },

  'a computer: the button in the footer beside the links; Esc in it leaves Settings open': async (t) => {
    const { page, assert } = t;
    const reports = await withWidget(t);
    await openSettings(t, 1280);
    const foot = sheet(page).locator('[slot=footer]');
    const button = foot.getByRole('button', { name: 'Send feedback' });
    await button.waitFor();
    const [line, box] = await Promise.all([foot.locator('.links').boundingBox(), button.boundingBox()]);
    assert.ok(box.x > line.x + line.width - 1, 'the button right of the links');
    assert.ok(Math.abs(box.y + box.height / 2 - (line.y + line.height / 2)) < 12, 'on one line');
    await page.screenshot({ path: `test-results/feedback-computer${t.engine === 'webkit' ? '-webkit' : ''}.png` });

    await button.click();
    await page.getByLabel('What happened?').fill('The ruler is off by a millimetre.');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    assert.equal(await feedbackOpen(page), false, 'Esc closed the feedback sheet');
    assert.equal(await settingsOpen(page), true, 'and only that one');
    assert.equal(reports.length, 0, 'nothing sent');
  },
};
