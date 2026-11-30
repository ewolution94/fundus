// F-511 Markdown: the sample notes opened, the preview (GFM tables, task boxes, strikethrough, links
// in a new tab, the web picture as its name and no request for it), Copy formatted and Copy HTML,
// saved as .md and as a page; a Google Docs paste the other way, opened formatted again; the
// phone's choice of Markdown or Preview; Markdown pasted on the home, and a file it refuses.

import { LANGS, LINK, NAME, WORD, dropNamed, fits, language } from './text-long.mjs';

const preview = (page) => page.locator('[data-out="preview"]');

const PASTED_MD =
  '## Offsite plan\n\nBring **coffee** and *cake*, see [the wiki](https://example.com/offsite).\n\n- book the room\n- send the invite\n\n| Who | Pays |\n| --- | --- |\n| Anna | 12,50 |\n\n![tracker](https://example.com/tracker.png)';

/** A paste of formatted text into a field, the way a browser hands it over. */
async function pasteHtml(page, selector, html) {
  await page.locator(selector).evaluate((el, html) => {
    const data = new DataTransfer();
    data.setData('text/html', html);
    data.setData('text/plain', 'plain');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, html);
}

export default {
  async 'the sample notes: the preview, then saved as .md and as a page'({ open, drop, sees, page, assert, save, choose, bytes, shot }) {
    await open('/markdown');
    await drop('text4-notes.md');
    await sees('text4-notes.md opened');
    const pv = preview(page);
    await pv.locator('h1', { hasText: 'Team offsite, 12 June' }).waitFor();
    assert.equal(await pv.locator('table th').count(), 3);
    assert.match(await pv.locator('td').nth(1).evaluate((td) => getComputedStyle(td).textAlign), /right/);
    assert.equal(await pv.locator('del').innerText(), 'Tuesday');
    assert.equal(await pv.locator('input[type=checkbox]').count(), 3);
    assert.equal(await pv.locator('input[type=checkbox]:checked').count(), 1);
    assert.ok(await pv.locator('input[type=checkbox]').first().isDisabled());
    const link = pv.getByRole('link', { name: 'on the wiki' });
    assert.equal(await link.getAttribute('target'), '_blank');
    assert.equal(await link.getAttribute('rel'), 'noopener noreferrer');
    // The picture from the web is its name; the one in the text is a picture.
    assert.equal(await pv.locator('[data-alt]').innerText(), '[Team logo]');
    assert.equal(await pv.locator('img').count(), 1);
    assert.match(await pv.locator('img').getAttribute('src'), /^data:image\/png/);
    await sees('1 picture from the web as its name');
    await shot('notes-1280', 1280);
    // Saved as it is.
    const md = await save();
    assert.equal(md.name, 'text4-notes.md');
    assert.deepEqual([...md.bytes], [...(await bytes('text4-notes.md'))]);
    // As a page: its title, the table, the web picture kept as written, nothing that runs.
    await choose('Save as', 'Web page .html');
    const html = await save();
    assert.equal(html.name, 'text4-notes.html');
    const text = new TextDecoder().decode(html.bytes);
    assert.match(text, /^<!doctype html>\n<html lang="en">/);
    assert.match(text, /<title>Team offsite, 12 June<\/title>/);
    assert.match(text, /<th align="right">Pays<\/th>/);
    assert.match(text, /<del>Tuesday<\/del>/);
    assert.match(text, /<img src="https:\/\/example\.com\/logo\.png" alt="Team logo">/);
    assert.doesNotMatch(text, /<script|onerror|target="_blank"/);
  },

  async 'Copy formatted gives a mail the HTML with inline styles, and a plain field the Markdown'({ open, fill, page, assert, engine, clipboard }) {
    await open('/markdown');
    await fill('Markdown', '# Plan\n\n| a | b |\n|---|--:|\n| 1 | 2 |\n\n- [x] done\n\n<img src=x onerror="alert(1)"> <script>alert(2)</script>');
    await preview(page).locator('table').waitFor();
    assert.equal(await preview(page).locator('script, [onerror]').count(), 0, 'sanitised');
    // A picture by an address of its own is never asked for: the preview shows its name.
    assert.equal(await preview(page).locator('img').count(), 0);
    assert.equal(await preview(page).locator('[data-alt]').innerText(), '[picture]');
    await page.getByRole('button', { name: 'Copy formatted' }).click();
    await page.getByRole('button', { name: 'Copied' }).waitFor();
    if (engine === 'chromium') {
      const got = await page.evaluate(async () => {
        const [item] = await navigator.clipboard.read();
        return { html: await (await item.getType('text/html')).text(), plain: await (await item.getType('text/plain')).text() };
      });
      assert.match(got.html, /<table style="border-collapse:collapse">/);
      assert.match(got.html, /<td align="right" style="border:1px solid #999;padding:4px 8px;text-align:right">2<\/td>/);
      assert.match(got.html, /☑ done/);
      assert.doesNotMatch(got.html, /script|onerror/);
      assert.match(got.plain, /^# Plan/);
    }
    await page.getByRole('button', { name: 'Copy HTML' }).click();
    if (engine === 'chromium') {
      const html = await clipboard();
      assert.match(html, /^<h1>Plan<\/h1>/);
      assert.doesNotMatch(html, /script|onerror/);
    }
  },

  async 'formatted text from Google Docs, to Markdown and back'({ open, choose, page, assert, bytes, sees, save, shot }) {
    await open('/markdown');
    await choose('Which way', 'Formatted → Markdown');
    await pasteHtml(page, '#markdown-html', new TextDecoder().decode(await bytes('text4-paste.html')));
    await sees('Pasted formatted text');
    // What was pasted, shown without its picture from the web.
    assert.equal(await page.locator('[data-out="pasted"] [data-alt]').innerText(), '[tracker]');
    assert.equal(await page.locator('[data-out="pasted"] img').count(), 0);
    assert.equal(await page.locator('[data-out="markdown"]').innerText(), PASTED_MD);
    await sees('A table keeps one line per row');
    await shot('pasted-1280', 1280);
    await shot('pasted-390', 390);
    const saved = await save();
    assert.equal(saved.name, 'offsite-plan.md');
    assert.equal(new TextDecoder().decode(saved.bytes), `${PASTED_MD}\n`);
    // The HTML behind it, editable.
    await page.getByRole('button', { name: 'Show the HTML' }).click();
    assert.match(await page.getByLabel('Formatted text or HTML', { exact: true }).inputValue(), /docs-internal-guid/);
    // And formatted again.
    await page.getByRole('button', { name: 'Open it formatted' }).click();
    assert.equal(await page.getByRole('radio', { name: 'Markdown → formatted' }).getAttribute('aria-checked'), 'true');
    assert.equal(await page.getByLabel('Markdown', { exact: true }).inputValue(), PASTED_MD);
    await preview(page).locator('h2', { hasText: 'Offsite plan' }).waitFor();
  },

  async 'HTML typed, and plain text pasted'({ open, choose, fill, page, assert, sees }) {
    await open('/markdown');
    await choose('Which way', 'Formatted → Markdown');
    await fill('Formatted text or HTML', '<p>Hello <b>you</b>, <s>no</s> <a href="https://example.com">yes</a></p>');
    assert.equal(await page.locator('[data-out="markdown"]').innerText(), 'Hello **you**, ~~no~~ [yes](https://example.com)');
    await page.getByRole('button', { name: 'Clear' }).click();
    await page.locator('#markdown-html').evaluate((el) => {
      const data = new DataTransfer();
      data.setData('text/plain', 'just words');
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    });
    await sees('That came without formatting');
  },

  async 'on the phone: Markdown or Preview, one at a time'({ open, fill, choose, page, assert, shot }) {
    await page.setViewportSize({ width: 390, height: 844 });
    await open('/markdown');
    await fill('Markdown', '# Hello\n\nSome *text*.');
    assert.ok(!(await preview(page).isVisible()), 'the preview waits behind its choice');
    const views = page.getByRole('radiogroup', { name: 'Markdown or preview' });
    assert.equal(await views.getByRole('radio', { name: 'Markdown', exact: true }).getAttribute('aria-checked'), 'true');
    await choose('Markdown or preview', 'Preview');
    await preview(page).locator('h1', { hasText: 'Hello' }).waitFor();
    assert.ok(!(await page.getByLabel('Markdown', { exact: true }).isVisible()));
    await shot('tabs-390', 390);
    // The arrow keys move the choice, as in every Seg.
    await views.getByRole('radio', { name: 'Preview', exact: true }).press('ArrowLeft');
    assert.ok(await page.getByLabel('Markdown', { exact: true }).isVisible());
    // From 760 px both sit side by side.
    await page.setViewportSize({ width: 1280, height: 900 });
    assert.ok(await preview(page).isVisible());
    assert.ok(!(await views.isVisible()));
  },

  async 'remembers the way and the format, not the text'({ open, choose, fill, page, assert }) {
    await open('/markdown');
    await fill('Markdown', '# Secret plan');
    await choose('Save as', 'Web page .html');
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    assert.equal(await page.getByLabel('Markdown', { exact: true }).inputValue(), '');
    await fill('Markdown', '# Other');
    assert.equal(await page.getByRole('radio', { name: 'Web page .html' }).getAttribute('aria-checked'), 'true');
    assert.ok(!(await page.evaluate(() => JSON.stringify(localStorage))).includes('Secret'));
  },

  async 'Markdown pasted on the home'({ open, page, assert }) {
    await open('/');
    await page.evaluate(() => {
      const data = new DataTransfer();
      data.setData('text/plain', '# Shopping\n\n- [ ] milk\n- [x] bread\n\n**Soon**');
      document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }));
    });
    await page.getByRole('link', { name: /Markdown/ }).first().click();
    await page.waitForSelector('main[data-ready]');
    await preview(page).locator('h1', { hasText: 'Shopping' }).waitFor();
    assert.equal(await preview(page).locator('input[type=checkbox]').count(), 2);
  },

  async 'a .md dropped on the home opens here with its line, once; a file it can’t read says so'({ open, drop, fill, choose, page, assert, sees, save }) {
    // Kept on the other way: a file from the home turns it back.
    await page.addInitScript(() => localStorage.setItem('fundus:tool:markdown', JSON.stringify({ mode: 'html', save: 'md' })));
    await open('/');
    await drop('text4-notes.md');
    await page.locator('a[href="/markdown"]').first().click();
    await page.waitForSelector('main[data-ready]');
    await sees('text4-notes.md opened');
    assert.equal(await page.getByRole('radio', { name: 'Markdown → formatted' }).getAttribute('aria-checked'), 'true');
    await preview(page).locator('h1', { hasText: 'Team offsite, 12 June' }).waitFor();
    assert.equal((await save()).name, 'text4-notes.md');
    // The other way and back: the box keeps what was typed, the file doesn't open again.
    await fill('Markdown', '# Mine');
    await choose('Which way', 'Formatted → Markdown');
    await choose('Which way', 'Markdown → formatted');
    await page.waitForTimeout(150);
    assert.equal(await page.getByLabel('Markdown', { exact: true }).inputValue(), '# Mine');
    await open('/');
    await drop('photo.png');
    await page.locator('a[href="/markdown"]').first().click();
    await page.waitForSelector('main[data-ready]');
    await page.getByRole('alert').filter({ hasText: 'photo.png isn’t a text file.' }).waitFor();
    assert.equal(await page.getByLabel('Markdown', { exact: true }).inputValue(), '');
  },

  async 'fits the phone'({ open, drop, sees, fitsPhone }) {
    await open('/markdown');
    await drop('text4-notes.md');
    await sees('text4-notes.md opened');
    await fitsPhone();
  },


  async 'fits a phone with long words, lines, a table and a long file name, in English and German'(t) {
    const { open, page, sees, shot } = t;
    const md = `# ${WORD}\n\n${WORD} [${WORD}](${LINK}) ${LINK}\n\n| ${WORD} | Betrag |\n| --- | ---: |\n| ${WORD}${WORD} | 1.234.567.890,12 € |\n\n\`\`\`\n${WORD} ${LINK} ${WORD}\n\`\`\`\n\n- [ ] ${WORD}\n> ${WORD}${WORD}\n\n\`${WORD}${WORD}\`\n`;
    for (const lang of LANGS) {
      await language(page, lang);
      await open('/markdown');
      // The way is kept: back to Markdown first.
      await page.locator('[role=radiogroup]').first().getByRole('radio').first().click();
      await dropNamed(page, `${NAME}.md`, md, 'text/markdown');
      await sees(NAME);
      await page.locator('[data-out="preview"] table').waitFor();
      await fits(t);
      // On the phone, the preview on its own.
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator('[role=radiogroup]').nth(1).getByRole('radio').nth(1).click();
      await fits(t);
      await shot(`long-${lang}-390`, 390);
      await page.setViewportSize({ width: 1280, height: 900 });
      // The other way: HTML typed in.
      await page.locator('[role=radiogroup]').first().getByRole('radio').nth(1).click();
      await page.locator('#markdown-html').fill(`<h2>${WORD}</h2><p>${WORD} <a href="${LINK}">${LINK}</a></p><table><tr><th>${WORD}</th><td>${WORD}${WORD}</td></tr></table>`);
      await page.locator('[data-out="markdown"]').waitFor();
      await fits(t);
    }
  },

  async 'formatted text pasted is work: leaving asks first'({ open, choose, page, assert }) {
    await open('/markdown');
    await choose('Way', 'Formatted → Markdown');
    await pasteHtml(page, '#markdown-html', '<h2>Plan</h2><p>Bring <b>coffee</b>.</p>');
    await page.locator('[data-out="markdown"]').waitFor();
    await page.locator('.crumbs a.back').click();
    const dialog = page.locator('dialog.leave');
    await dialog.waitFor({ state: 'visible', timeout: 3000 });
    await dialog.getByRole('button', { name: 'Stay', exact: true }).click();
    await dialog.waitFor({ state: 'hidden' });
    assert.ok((await page.locator('[data-out="markdown"]').innerText()).includes('**coffee**'));
  },
};
