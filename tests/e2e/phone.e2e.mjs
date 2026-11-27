// Every tool at 390 px, as it opens and with every field filled to excess: a fifteen-digit number in
// each number field, a long German compound and a long link in each text field and text area. Then
// the layout audit (tests/e2e/layout.mjs): nothing wider than the screen, out of its box, or on top
// of other text. Files aren't dropped here; each tool's own tests check its results on a phone.
//
//   node tests/e2e/run.mjs phone [--grep <tool id>]
//
// In English and in German, whose words run longer.

import { TOOLS } from '../../shared/catalog.mjs';

const NUMBER = '333333333333333';
const WORDS = 'Grundstücksverkehrsgenehmigungszuständigkeitsübertragungsverordnung https://example.com/a/very/long/path/that/keeps/going/and/going?with=query&and=more';
const SKIP = new Set(['date', 'time', 'datetime-local', 'month', 'week', 'color', 'range', 'checkbox', 'radio', 'file', 'hidden', 'button', 'submit', 'reset']);

const tests = {};
for (const lang of ['en', 'de'])
for (const tool of TOOLS) {
  tests[`${tool.id}: F-${tool.no} fits a phone, empty and filled to excess (${lang})`] = async ({ page, open, assert, audit }) => {
    await page.addInitScript((language) => localStorage.setItem('fundus:prefs', JSON.stringify({ language })), lang);
    await page.setViewportSize({ width: 390, height: 844 });
    await open(`/${tool.path}`);
    await page.waitForTimeout(300);
    const empty = await audit();
    const fields = page.locator('main input, main textarea');
    const count = await fields.count();
    for (let i = 0; i < count; i++) {
      const field = fields.nth(i);
      const kind = await field.evaluate((el) => ({
        type: el instanceof HTMLInputElement ? el.type : 'textarea',
        mode: el.getAttribute('inputmode') ?? '',
        off: el.disabled || el.readOnly || !el.checkVisibility(),
      }));
      if (kind.off || SKIP.has(kind.type)) continue;
      const numeric = kind.type === 'number' || kind.mode === 'numeric' || kind.mode === 'decimal';
      await field.fill(numeric ? NUMBER : kind.type === 'textarea' ? `${WORDS}\n${WORDS}` : WORDS, { timeout: 2000 }).catch(() => {});
    }
    // Out of the last field, so a value typed is taken (some take it on blur).
    await page.locator('main h1').first().click({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(400);
    const filled = await audit();
    const all = [...empty.map((p) => `empty: ${p}`), ...filled.filter((p) => !empty.includes(p)).map((p) => `filled: ${p}`)];
    assert.deepEqual(all, [], all.join('\n'));
  };
}

export default tests;
