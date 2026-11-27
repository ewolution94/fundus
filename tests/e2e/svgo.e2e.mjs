// F-915 Optimise an SVG: an editor's file made smaller with its title kept and the viewBox there,
// before and after as pictures, the switches (kept), several files as a ZIP, markup pasted or typed,
// broken markup said plainly, the data URIs, markup pasted on the home, German.

import { unzipSync } from 'fflate';
import { enlarged, longNamed, phoneTests } from './preview.mjs';

const decode = (bytes) => new TextDecoder().decode(bytes);
const code = (page, nth = 0) => page.locator('.svgo-work pre').nth(nth).evaluate((el) => el.textContent);

/** Both previews are pictures that decoded (an <img> from a blob URL, never markup in the page). */
async function previews(page, assert) {
  await page.waitForFunction(() => [...document.querySelectorAll('.svgo-pair img')].length === 2 && [...document.querySelectorAll('.svgo-pair img')].every((i) => i.complete && i.naturalWidth > 0));
  for (const src of await page.locator('.svgo-pair img').evaluateAll((imgs) => imgs.map((i) => i.src))) assert.match(src, /^blob:/);
  assert.equal(await page.locator('main svg title').count(), 0, 'the drawing itself never enters the page');
}

export default {
  async 'an editor’s file: smaller, title and viewBox kept, before and after side by side'({ open, drop, save, assert, page, sees, bytes }) {
    await open('/optimise-an-svg');
    await drop('dev-messy.svg');
    await previews(page, assert);
    const saved = await save();
    assert.equal(saved.name, 'dev-messy-min.svg');
    const before = await bytes('dev-messy.svg');
    const svg = decode(saved.bytes);
    assert.ok(saved.bytes.length < before.length * 0.5, `${saved.bytes.length} of ${before.length}`);
    assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'), svg.slice(0, 80));
    assert.doesNotMatch(svg, /<\?xml|<!--|inkscape|sodipodi|metadata|rdf:|display:none/);
    assert.match(svg, /<title[^>]*>Fundus badge<\/title>/);
    assert.match(svg, /<desc[^>]*>A yellow badge/);
    assert.match(svg, /viewBox="0 0 64 64"/);
    assert.match(svg, /x="46\.123"/, 'three places by default');
    assert.equal(await code(page), svg, 'the markup shown is what Save gives');
    // The big result: after, before, the saving.
    const big = await page.locator('.big').innerText();
    assert.match(big, /−\d\d %/);
    await sees('The viewBox always stays');
  },

  async 'switches change the file, and are kept'({ open, drop, save, check, choose, assert, page }) {
    await open('/optimise-an-svg');
    await drop('dev-messy.svg');
    await check('Title and description', false);
    await check('Without width and height', true);
    await choose('Precision', '1');
    await page.waitForFunction(() => document.querySelector('.svgo-work pre')?.textContent.includes('x="46.1"'));
    const svg = decode((await save()).bytes);
    assert.doesNotMatch(svg, /<title|<desc/);
    assert.doesNotMatch(svg, /\s(width|height)="241/);
    assert.match(svg, /viewBox="0 0 64 64"/);
    await check('Indented', true);
    await page.waitForFunction(() => document.querySelector('.svgo-work pre')?.textContent.includes('\n  <'));
    await page.waitForTimeout(100);
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    assert.equal(await page.getByRole('switch', { name: /^Title and description/ }).getAttribute('aria-checked'), 'false');
    assert.equal(await page.getByRole('switch', { name: /^Indented/ }).getAttribute('aria-checked'), 'true');
    assert.equal(await page.getByRole('radio', { name: '1', exact: true }).getAttribute('aria-checked'), 'true');
    assert.equal(await page.locator('.svgo-pair').count(), 0, 'the files aren’t kept');
  },

  async 'several files: each saved on its own under the Many files count'({ open, drop, save, assert, sees }) {
    await open('/optimise-an-svg');
    await drop(['logo.svg', 'wide.svg', 'foreign.svg', 'dev-messy.svg']);
    await sees('4 files:');
    const each = await save({ count: 4 });
    assert.deepEqual(each.map((f) => f.name).sort(), ['dev-messy-min.svg', 'foreign-min.svg', 'logo-min.svg', 'wide-min.svg']);
  },

  async 'several files: one shown at a time, a ZIP from the count on'({ open, drop, save, assert, page, sees }) {
    // The count set before the page loads (a reload after the worker started trips WebKit's COEP
    // check on Vite's dev server).
    await page.addInitScript(() => localStorage.setItem('fundus:shared', JSON.stringify({ zipFrom: 2 })));
    await open('/optimise-an-svg');
    await drop(['logo.svg', 'wide.svg', 'foreign.svg', 'dev-messy.svg']);
    await sees('4 files:');
    const out = await save();
    assert.equal(out.name, 'svgs.zip');
    const zip = unzipSync(out.bytes);
    assert.deepEqual(Object.keys(zip).sort(), ['dev-messy-min.svg', 'foreign-min.svg', 'logo-min.svg', 'wide-min.svg']);
    for (const [name, data] of Object.entries(zip)) assert.match(decode(data), /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/, name);
    assert.match(decode(zip['foreign-min.svg']), /<foreignObject/);
    // Show another one: a tap on its row, and its markup comes up.
    await page.getByRole('button', { name: 'Show wide.svg' }).click();
    await page.waitForFunction(() => document.querySelector('.svgo-work pre')?.textContent.includes('<circle'));
    assert.equal(await page.getByRole('button', { name: 'Show wide.svg' }).getAttribute('aria-pressed'), 'true');
    await previews(page, assert);
    // Removing one leaves three in the ZIP.
    await page.getByRole('button', { name: /Remove/ }).first().click();
    assert.equal(Object.keys(unzipSync((await save()).bytes)).length, 3);
  },

  async 'markup typed in, or pasted anywhere on the page'({ open, assert, page, save, fill }) {
    await open('/optimise-an-svg');
    const use = page.getByRole('button', { name: 'Optimise this' });
    assert.equal(await use.isDisabled(), true);
    await fill('SVG markup', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><!-- hi --><rect x="0.123456" width="5" height="5" fill="#FF0000"/></svg>');
    await use.click();
    const first = await save();
    assert.equal(first.name, 'pasted-min.svg');
    assert.equal(decode(first.bytes), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path fill="red" d="M.123 0h5v5h-5z"/></svg>');
    // Pasted on the page itself (not in a field): a second file.
    await page.evaluate(() => {
      const data = new DataTransfer();
      data.setData('text/plain', '<svg xmlns="http://www.w3.org/2000/svg"><circle r="4.000001"/></svg>');
      document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }));
    });
    await page.getByText('pasted-2.svg').waitFor();
    const both = await save({ count: 2 });
    assert.equal(decode(both.find((f) => f.name === 'pasted-2-min.svg').bytes), '<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>');
  },

  async 'ids: shortened once the styles moved onto the elements; kept, and said, when a stylesheet stays'({ open, page, fill, check, save, sees, assert }) {
    await open('/optimise-an-svg');
    await fill('SVG markup', '<svg xmlns="http://www.w3.org/2000/svg"><style>.a{fill:red}</style><defs><circle id="the-dot" r="3"/></defs><use href="#the-dot" class="a"/></svg>');
    await page.getByRole('button', { name: 'Optimise this' }).click();
    const inlined = decode((await save()).bytes);
    assert.doesNotMatch(inlined, /<style|the-dot/);
    assert.match(inlined, /<circle id="a" r="3"\/>/);
    assert.equal(await page.getByText('Ids kept as they are').count(), 0);
    await page.getByRole('button', { name: /Remove/ }).click();
    await fill('SVG markup', '<svg xmlns="http://www.w3.org/2000/svg"><style>.a:hover{fill:red}</style><defs><circle id="the-dot" r="3"/></defs><use href="#the-dot" class="a"/></svg>');
    await page.getByRole('button', { name: 'Optimise this' }).click();
    await sees('Ids kept as they are: the file has a stylesheet that may use them.');
    assert.match(decode((await save()).bytes), /id="the-dot"/);
    await check('Shorten ids', false);
    await page.getByText('Ids kept as they are').waitFor({ state: 'detached' });
  },

  async 'broken markup: where it breaks, in plain words'({ open, page, fill, sees, assert }) {
    await open('/optimise-an-svg');
    await fill('SVG markup', '<svg xmlns="http://www.w3.org/2000/svg">\n  <g>\n</svg>');
    await page.getByRole('button', { name: 'Optimise this' }).click();
    await sees('pasted.svg can’t be read: line 3, column 6, Unexpected close tag.');
    assert.equal(await page.locator('.svgo-work').count(), 0);
  },

  async 'data URIs, URL-encoded and base64'({ open, drop, page, choose, assert, clipboard, engine, sees }) {
    await open('/optimise-an-svg');
    await drop('logo.svg');
    await page.waitForFunction(() => document.querySelectorAll('.svgo-work pre').length === 2);
    const svg = await code(page);
    const url = await code(page, 1);
    assert.ok(url.startsWith("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'"), url);
    assert.ok(!url.includes('"') && !url.includes('#') && !url.includes('<'));
    assert.equal(decodeURIComponent(url.split(',').slice(1).join(',')).replace(/'/g, '"'), svg);
    // The URI draws the same picture.
    assert.ok(await page.evaluate((u) => new Promise((r) => { const i = new Image(); i.onload = () => r(i.naturalWidth > 0); i.onerror = () => r(false); i.src = u; }), url));
    await sees(`${url.length} characters`);
    await page.getByRole('button', { name: 'Copy URI' }).click();
    if (engine === 'chromium') assert.equal(await clipboard(), url);
    await choose('Data URI', 'Base64');
    await page.waitForFunction(() => document.querySelectorAll('.svgo-work pre')[1]?.textContent.startsWith('data:image/svg+xml;base64,'));
    const b64 = await code(page, 1);
    assert.equal(Buffer.from(b64.split(',')[1], 'base64').toString('utf8'), svg);
  },

  async 'a reload while the next tools are being found leaves no error'({ open, drop, page }) {
    // The page reloads itself the moment the result is ready, while NextTools reads it for each
    // tool: WebKit used to report a blob read cut off by the leaving page as an error of the page's.
    for (let i = 0; i < 6; i++) {
      await open('/optimise-an-svg');
      await page.evaluate((wait) => {
        const tick = () => {
          const save = document.querySelector('button.save');
          if (save && !save.disabled) setTimeout(() => location.reload(), wait);
          else requestAnimationFrame(tick);
        };
        tick();
      }, i * 2);
      await drop('logo.svg');
      await page.waitForEvent('load');
      await page.waitForSelector('main[data-ready]');
    }
  },

  async 'SVG markup pasted on the home'({ open, page, assert }) {
    await open('/');
    await page.evaluate(() => localStorage.setItem('fundus:shared', JSON.stringify({ dev: true })));
    await page.reload();
    await page.evaluate(() => {
      const data = new DataTransfer();
      data.setData('text/plain', '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20.0000001" height="20"/></svg>');
      document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }));
    });
    await page.getByRole('link', { name: /Optimise an SVG/ }).first().click();
    await page.waitForSelector('main[data-ready]');
    await page.waitForFunction(() => document.querySelector('.svgo-work pre')?.textContent === '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><path d="M0 0h20v20H0z"/></svg>');
    assert.equal(await page.locator('.file b').innerText(), 'pasted.svg');
  },

  async 'in German'({ open, page, sees, drop }) {
    await open('/optimise-an-svg');
    await page.evaluate(() => localStorage.setItem('fundus:prefs', JSON.stringify({ language: 'de' })));
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    await sees('SVG-Dateien hier ablegen');
    await drop('dev-messy.svg');
    await sees('Die viewBox bleibt immer');
    await sees('URL-kodiert');
  },

  async 'looks'({ open, drop, page, shot }) {
    await open('/optimise-an-svg');
    await shot('empty-390', 390);
    await drop(['dev-messy.svg', 'wide.svg']);
    await page.waitForFunction(() => document.querySelectorAll('.svgo-work pre').length === 2);
    await shot('two-390', 390);
    await shot('two-1280', 1280);
  },

  async 'fits a phone'({ open, drop, page, fitsPhone }) {
    await open('/optimise-an-svg');
    await drop(['dev-messy.svg', 'wide.svg']);
    await page.waitForFunction(() => document.querySelectorAll('.svgo-work pre').length === 2);
    await fitsPhone();
  },

  async 'before and after open large, as a pair'({ open, drop, assert, page, shot }) {
    await open('/optimise-an-svg');
    await drop('dev-messy.svg');
    await previews(page, assert);
    const before = await enlarged(page, 0);
    assert.match(before.what, /1 of 2/);
    assert.match(before.what, /Before · dev-messy\.svg/);
    const after = await enlarged(page, 1, shot);
    assert.match(after.what, /2 of 2/);
    assert.match(after.what, /After · dev-messy\.svg/);
  },

  ...phoneTests('a long German file name fits a phone', async (t) => {
    await t.open('/optimise-an-svg');
    const first = await longNamed(t, 'dev-messy.svg', 'svg', 'image/svg+xml');
    const second = await longNamed(t, 'wide.svg', 'svg', 'image/svg+xml');
    await t.page.locator('input[type=file]').first().setInputFiles([first, { ...second, name: second.name.replace('.svg', '_breit.svg') }]);
    await t.page.waitForFunction(() => document.querySelectorAll('.svgo-work pre').length === 2);
    await t.fitsPhone();
  }),
};
