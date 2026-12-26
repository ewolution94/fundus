// What Folio's runner needs to know about Fundus (folio/e2e/README.md): the checks every app gets.
// From development/:  node folio/e2e/run.mjs fundus [--grep words]
// Every tool's own tests are beside it (<id>.e2e.mjs, run.mjs), Fundus's from before; they check the
// tools' layouts too, so this file takes one tool of each kind.

import assert from 'node:assert/strict';
import { TOOLS } from '../../shared/catalog.mjs';

const tool = (path, ready = 'main h1') => ({ name: path, path: `/${path}`, ready });

/** Every remembered option turned into something else of its kind: an old version's, or a damaged one. */
const spoil = (v) => (Array.isArray(v) ? [null, 42, 'text', {}] : v === null ? null : typeof v === 'object' ? {} : typeof v === 'string' ? 'text' : typeof v === 'number' ? -1e9 : v);

async function damaged(t, share) {
  const page = await t.page({ lang: 'en', storage: { 'fundus:shared': '{"dev":true}' } });
  const wrong = [];
  for (const { id, path } of TOOLS.filter((_, i) => i % 4 === share)) {
    const key = `fundus:tool:${id}`;
    const read = () => page.evaluate((k) => localStorage.getItem(k), key);
    await page.goto(`${t.base}/${path}`);
    await page.locator('main h1').waitFor();
    await page.waitForTimeout(250);
    const kept = await read();
    if (!kept) continue;
    const bad = JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(kept)).map(([k, v]) => [k, spoil(v)])));
    for (const value of ['null', '[]', bad]) {
      const said = t.problems.length;
      await page.goto(`${t.base}/__e2e__`);
      await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, value]);
      await page.goto(`${t.base}/${path}`);
      const opens = await page.locator('main h1').waitFor({ timeout: 2500 }).then(() => true, () => false);
      await page.waitForTimeout(150);
      const errors = [...new Set(t.problems.splice(said).map((p) => p.text))];
      if (!opens || errors.length) wrong.push(`${id}, ${value.slice(0, 120)}: ${opens ? '' : "doesn't open; "}${errors.join('; ').slice(0, 160)}`);
    }
  }
  assert.deepEqual(wrong, []);
}

export default {
  align: ['header.top', 'main'],
  pages: [
    { name: 'home', align: ['header.top', '.register, .viewbar'], path: '/', ready: 'main.main a' },
    tool('shrink-a-photo'),
    tool('split-a-bill'),
    tool('count-words'),
    tool('dates-and-weeks'),
    tool('qr-code'),
    tool('format-json'),
    { name: 'about', path: '/about', ready: 'main.about h1' },
    { name: 'licences', path: '/licences', ready: 'main h1' },
  ],
  storage: [
    { key: 'fundus:prefs', value: { language: 'en', view: 'wall' } },
    { key: 'fundus:shared', value: { photoFormat: 'jpg', quality: 80, sizeTarget: 3, pageSize: 'a4', units: 'metric', decimal: 'comma', week: 'iso', homeZone: 'Europe/Berlin', endBar: true, names: 'same', zipFrom: 3, passwordWords: 'de', csv: 'comma', dev: true, offline: false } },
    { key: 'fundus:pins', value: ['shrink', 'qr'] },
    { key: 'fundus:recents', value: ['count', 'bill'] },
    { key: 'fundus:palette', value: 'mono' },
    { key: 'fundus:theme', value: 'dark' },
    { key: 'fundus:motion', value: 'reduced' },
  ],
  sheets: [{ name: 'settings', opener: (page) => page.locator('ewo-settings-button button').first() }],
  tests: {
    'every tool opens with damaged options (1 of 4)': (t) => damaged(t, 0),
    'every tool opens with damaged options (2 of 4)': (t) => damaged(t, 1),
    'every tool opens with damaged options (3 of 4)': (t) => damaged(t, 2),
    'every tool opens with damaged options (4 of 4)': (t) => damaged(t, 3),
  },
};
