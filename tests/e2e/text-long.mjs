// Long values for the Text shelf's phone checks (and Text from a photo's): a German compound, a long
// link, a long line, a long German file name, and the page in English or German. Not a test file
// itself (no .e2e.mjs): the tools' own e2e files import it.

import { audit } from './layout.mjs';

export const WORD = 'Grundstücksverkehrsgenehmigungszuständigkeitsübertragungsverordnung';
export const LINK = 'https://example.com/a/very/long/path/that/keeps/going/and/going?with=query&and=more';
/** One line far wider than a phone, with words that don't break by themselves. */
export const LINE = `${WORD} ${LINK} Donaudampfschifffahrtsgesellschaftskapitänsmützenabzeichen Rindfleischetikettierungsüberwachungsaufgabenübertragungsgesetz ${'Ende '.repeat(12).trim()}`;
/** A paragraph of such lines, a blank line, and some more. */
export const TEXT = `${LINE}\n${WORD}${WORD}\n\n${LINE} ${LINE}\n`;
/** A file name that won't fit any row on a phone. */
export const NAME = `${WORD}-Entwurf-endgültig-überarbeitet-2026-11-27`;

export const LANGS = ['en', 'de'];

/** The page in this language from the next page load on. */
export async function language(page, lang) {
  await page.addInitScript((language) => localStorage.setItem('fundus:prefs', JSON.stringify({ language })), lang);
}

/** A made-up file in the tool's file picker (the first one on the page, or `nth`). */
export async function dropNamed(page, name, body, type = 'text/plain', nth = 0) {
  await page
    .locator('input[type=file]')
    .nth(nth)
    .setInputFiles({ name, mimeType: type, buffer: Buffer.from(body) });
}

// layout.mjs's audit cuts a text's box by the boxes above its element, but not by the element itself:
// text straight inside a box that scrolls (a result's <pre> with a max height) reads as lying over
// what's below it, and a sideways-scrolling one as running off the screen. Until the audit counts the
// element itself (the diff is with the lead), the checks here run it that way; once it does, the
// pattern finds nothing to change and this is the audit as it is.
const source = audit.toString().replace(/for \(let e = el\.parentElement; e && e !== document\.body; e = e\.parentElement\)/g, 'for (let e = el; e && e !== document.body; e = e.parentElement)');
const own = new Function(`return (${source})`)();

/** A label, a heading or a button whose word breaks in the middle ("SCHRIFTGRÖSS-E"): German's
 *  compounds do it where English fits. What people typed or dropped may break (the test's long words,
 *  thirty letters and more, are left out); the tool's own words shouldn't. */
function brokenWords() {
  const out = [];
  for (const el of document.querySelectorAll('main dt, main .h, main button, main [role="radio"], main label')) {
    if (!el.checkVisibility() || el.closest('[data-layout-skip]')) continue;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      for (const m of node.textContent.matchAll(/[\p{L}\p{N}]+/gu)) {
        if (m[0].length >= 30) continue;
        const range = document.createRange();
        range.setStart(node, m.index);
        range.setEnd(node, m.index + m[0].length);
        const lines = new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top)));
        if (lines.size > 1) out.push(`${el.tagName.toLowerCase()} “${m[0]}” breaks inside the word`);
      }
    }
  }
  return [...new Set(out)];
}

/** fitsPhone(), with that one change: at 390 px nothing out of the screen, its box, or on other text;
 *  and the tool's own labels whole. */
export async function fits({ page, assert }) {
  const size = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(150);
  const problems = [...(await page.evaluate(own)), ...(await page.evaluate(brokenWords))];
  assert.deepEqual(problems, [], `doesn't fit a phone:\n${problems.join('\n')}`);
  await page.setViewportSize(size);
}
