import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GROUPS, CODECS, FEATURES, utcOffset, px, show, display, factName, toMarkdown, toJson } from '../../src/tools/browser/browser.ts';

const words = { yes: 'yes', no: 'no', unknown: 'not told', pending: 'asking …' };
const parts = { top: 'top', right: 'right', bottom: 'bottom', left: 'left', zoom: 'zoom', storage: '{used} used of {quota}', plays: 'plays', encodes: 'encodes', vendor: 'vendor' };

test('the UTC offset from getTimezoneOffset (minutes west)', () => {
  assert.equal(utcOffset(-60), 'UTC+01:00', 'Berlin in winter');
  assert.equal(utcOffset(-120), 'UTC+02:00', 'Berlin in summer');
  assert.equal(utcOffset(0), 'UTC+00:00');
  assert.equal(utcOffset(300), 'UTC−05:00', 'New York in winter');
  assert.equal(utcOffset(-330), 'UTC+05:30', 'India');
  assert.equal(utcOffset(-345), 'UTC+05:45', 'Nepal');
  assert.equal(utcOffset(570), 'UTC−09:30', 'the Marquesas');
  assert.equal(px('47px'), 47);
  assert.equal(px('0px'), 0);
  assert.equal(px('20.333px'), 20.33);
  assert.equal(px(''), 0);
});

test('a fact as a line: sizes, yes and no, lists, parts, and what is still being asked', () => {
  assert.equal(show({ width: 390, height: 844 }, words), '390 × 844');
  assert.equal(show(true, words), 'yes');
  assert.equal(show(false, words), 'no');
  assert.equal(show(null, words), 'not told');
  assert.equal(show('', words), 'not told');
  assert.equal(show(undefined, words), 'asking …');
  assert.equal(show(['de-DE', 'de', 'en'], words), 'de-DE, de, en');
  assert.equal(show([], words), 'not told');
  assert.equal(show(2.625, words), '2.625');
  assert.equal(show({ top: 47, right: 0, bottom: 34, left: 0 }, words, parts), 'top 47 · right 0 · bottom 34 · left 0');
  // Empty parts are left out; a GPU that names nothing is still there.
  assert.equal(show({ vendor: 'apple', architecture: '', description: '' }, words, parts), 'vendor apple');
  assert.equal(show({ vendor: '', architecture: '' }, words, parts), 'yes');
  assert.equal(show({ plays: true, encodes: null }, words, parts), 'plays yes');
});

test('units and shapes for the few that need them', () => {
  assert.equal(display('memory', 8, words), '8 GB');
  assert.equal(display('colorDepth', 30, words), '30 bit');
  assert.equal(display('storage', { usage: 12_345, quota: 287_400_000_000 }, words, parts), '12 KB used of 287.4 GB');
  assert.equal(display('storage', { usage: 12_345, quota: 287_400_000_000 }, words, { storage: '{used} belegt von {quota}' }, 'comma'), '12 KB belegt von 287,4 GB');
  assert.equal(display('visualViewport', { width: 390, height: 664.5, scale: 1 }, words, parts), '390 × 664.5 · zoom 1×');
  assert.equal(display('orientation', { type: 'portrait-primary', angle: 0 }, words), 'portrait-primary, 0°');
  assert.equal(display('memory', null, words), 'not told');
  assert.equal(display('memory', undefined, words), 'asking …');
  assert.equal(display('viewport', { width: 1280, height: 900 }, words), '1280 × 900');
});

test('the groups: every fact once, the codecs and features named the web’s way', () => {
  const keys = GROUPS.flatMap(([, k]) => k);
  assert.equal(new Set(keys).size, keys.length);
  assert.deepEqual(GROUPS.map(([g]) => g), ['screen', 'prefs', 'input', 'locale', 'device', 'browser', 'codecs', 'graphics', 'features']);
  assert.deepEqual(GROUPS.find(([g]) => g === 'codecs')[1], CODECS.map((c) => c.key));
  assert.deepEqual(GROUPS.find(([g]) => g === 'features')[1], FEATURES.map((f) => f.key));
  assert.deepEqual(CODECS.map((c) => c.name), ['H.264', 'HEVC', 'VP9', 'AV1', 'AAC', 'Opus']);
  for (const c of CODECS) assert.ok(c.mime.includes(c.codec), `${c.key}: the container's codec is the one WebCodecs asks for`);
  assert.equal(factName('codecs', 'av1', { facts: {} }), 'AV1');
  assert.equal(factName('features', 'has', { facts: {} }), ':has()');
  assert.equal(factName('screen', 'dpr', { facts: { dpr: 'Pixel ratio' } }), 'Pixel ratio');
});

const facts = {
  screen: { viewport: { width: 390, height: 664 }, dpr: 3, safeArea: { top: 47, right: 0, bottom: 34, left: 0 } },
  browser: { userAgent: 'Mozilla/5.0 (iPhone | test)', mobile: null, highEntropy: undefined },
  codecs: { h264: { plays: true, smooth: true, efficient: true, encodes: false } },
  features: { has: true, anchor: false },
};
const labels = {
  title: 'This browser',
  read: 'Read by Fundus (F-917) on 2026-11-26 14:03, UTC+01:00.',
  groups: { screen: 'Screen', browser: 'Browser', codecs: 'Codecs', features: 'Newer features' },
  facts: { viewport: 'Viewport', dpr: 'Pixel ratio', safeArea: 'Safe area', userAgent: 'User agent', mobile: 'Mobile', highEntropy: 'More hints' },
  parts: { ...parts, smooth: 'smooth', efficient: 'saves power' },
};

test('Markdown for a bug report: a table per group, pipes escaped, in the order shown', () => {
  const md = toMarkdown(facts, labels, words);
  assert.equal(
    md,
    [
      '## This browser',
      '',
      'Read by Fundus (F-917) on 2026-11-26 14:03, UTC+01:00.',
      '',
      '### Screen',
      '',
      '| | |',
      '|---|---|',
      '| Viewport | 390 × 664 |',
      '| Pixel ratio | 3 |',
      '| Safe area | top 47 · right 0 · bottom 34 · left 0 |',
      '',
      '### Browser',
      '',
      '| | |',
      '|---|---|',
      '| User agent | Mozilla/5.0 (iPhone \\| test) |',
      '| Mobile | not told |',
      '| More hints | asking … |',
      '',
      '### Codecs',
      '',
      '| | |',
      '|---|---|',
      '| H.264 | plays yes · smooth yes · saves power yes · encodes no |',
      '',
      '### Newer features',
      '',
      '| | |',
      '|---|---|',
      '| :has() | yes |',
      '| Anchor positioning | no |',
      '',
    ].join('\n'),
  );
});

test('JSON: the facts as they are, in the groups’ order, a question still open as null', () => {
  const out = toJson(facts, { by: 'Fundus F-917', date: '2026-11-26T13:03:00.000Z' });
  assert.ok(out.endsWith('}\n'));
  const j = JSON.parse(out);
  assert.deepEqual(Object.keys(j), ['read', 'screen', 'browser', 'codecs', 'features']);
  assert.deepEqual(j.read, { by: 'Fundus F-917', date: '2026-11-26T13:03:00.000Z' });
  assert.deepEqual(j.screen.safeArea, { top: 47, right: 0, bottom: 34, left: 0 });
  assert.deepEqual(Object.keys(j.browser), ['userAgent', 'mobile', 'highEntropy']);
  assert.equal(j.browser.highEntropy, null);
  assert.equal(j.codecs.h264.encodes, false);
  assert.deepEqual(Object.keys(j.features), ['has', 'anchor']);
});
