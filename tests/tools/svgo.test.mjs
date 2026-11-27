import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, config, run, looksLikeSvg, utf8Size, saved, idsKept, dataUriUrl, dataUriBase64 } from '../../src/tools/svgo/svgo.ts';

// An editor's file in miniature: a declaration, a comment, metadata, long decimals, unused ids and
// defs, a colour in rgb(), a title and a description, a size.
const MESSY = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Created with an editor -->
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="128" height="64" viewBox="0 0 128 64" id="root">
  <title>Two bars</title>
  <desc>A yellow ground with two bars.</desc>
  <metadata><info>made somewhere</info></metadata>
  <defs><linearGradient id="unused"><stop offset="0" stop-color="#ff0000"/></linearGradient><circle id="dot" r="3.0000001"/></defs>
  <rect id="ground" width="128.000001" height="64.000001" fill="rgb(255, 225, 74)"/>
  <path id="bar-one" d="M 16.123456,20.000000 L 48.000000,20.000000 L 48.000000,28.000000 L 16.123456,28.000000 Z" fill="#121212"/>
  <use xlink:href="#dot" x="100.987654" y="32"/>
</svg>`;

test('the defaults: smaller, valid, title and description and the viewBox kept', () => {
  const { data, problem } = run(MESSY, DEFAULTS);
  assert.equal(problem, undefined);
  assert.ok(data.length < MESSY.length * 0.75, `${data.length} of ${MESSY.length}`);
  assert.ok(data.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
  assert.doesNotMatch(data, /<\?xml|<!--|metadata|unused|\n/);
  assert.match(data, /<title>Two bars<\/title>/);
  assert.match(data, /<desc>A yellow ground with two bars\.<\/desc>/);
  assert.match(data, /viewBox="0 0 128 64"/);
  assert.match(data, /width="128" height="64"/);
  // Ids: the one a <use> needs stays (shortened), the rest go.
  assert.doesNotMatch(data, /id="(root|ground|bar-one)"/);
  const id = data.match(/<circle id="([^"]+)"/)?.[1];
  assert.ok(id && id.length <= 2, 'the dot is shortened');
  assert.match(data, new RegExp(`href="#${id}"`));
  // Colours shortened, numbers to three places.
  assert.match(data, /fill="#ffe14a"/);
  assert.match(data, /x="100\.988"/);
  assert.doesNotMatch(data, /rgb\(/);
});

test('each switch does its one thing', () => {
  const off = run(MESSY, { ...DEFAULTS, cleanupIds: false, convertColors: false }).data;
  assert.match(off, /id="ground"/);
  assert.match(off, /href="#dot"/);
  assert.match(off, /rgb\(255, ?225, ?74\)/);
  const bare = run(MESSY, { ...DEFAULTS, keepMeta: false, removeDimensions: true }).data;
  assert.doesNotMatch(bare, /<title|<desc/);
  assert.doesNotMatch(bare, /\swidth="128"/);
  assert.match(bare, /viewBox="0 0 128 64"/);
  // Without a viewBox of its own, taking the size off adds one.
  assert.equal(run('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="20"/>', { ...DEFAULTS, removeDimensions: true }).data, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 20"/>');
  // Styles: a rule that applies once moves onto its element; with the switch off the block stays.
  const styled = '<svg xmlns="http://www.w3.org/2000/svg"><style>.a{fill:red}</style><rect class="a" width="5" height="5"/></svg>';
  assert.doesNotMatch(run(styled, DEFAULTS).data, /<style/);
  assert.match(run(styled, { ...DEFAULTS, inlineStyles: false }).data, /<style>\.a\{fill:red\}<\/style>/);
  // Precision: fewer places, shorter numbers.
  assert.match(run(MESSY, { ...DEFAULTS, precision: 1 }).data, /x="101"/);
  assert.match(run(MESSY, { ...DEFAULTS, precision: 5 }).data, /x="100\.98765"/);
  // Indented: one element a line.
  const pretty = run(MESSY, { ...DEFAULTS, pretty: true }).data;
  assert.ok(pretty.split('\n').length > 5 && pretty.includes('\n  <'));
  assert.ok(pretty.endsWith('\n'));
});

test('ids and a stylesheet: inlined first, then shortened; a stylesheet that stays keeps them', () => {
  const ids = '<defs><circle id="the-dot" r="3"/></defs><use href="#the-dot" x="5"/><rect id="unused-id" width="5" height="5"/>';
  const svg = (style, shapes = '<rect class="a" width="5" height="5"/>') => `<svg xmlns="http://www.w3.org/2000/svg"><style>${style}</style>${shapes}${ids}</svg>`;
  // Every rule moves onto its element, the <style> goes before cleanupIds runs: the ids are shortened.
  const inlined = run(svg('.a{fill:red}'), DEFAULTS).data;
  assert.doesNotMatch(inlined, /<style|the-dot|unused-id/);
  assert.match(inlined, /<circle id="a" r="3"\/>.*href="#a"/);
  assert.equal(idsKept(inlined, DEFAULTS), false);
  // What can't move (a :hover, a media query, a class on several elements) keeps the stylesheet,
  // and SVGO keeps every id, as it may be looked up there: the tool says so.
  for (const kept of [svg('.a:hover{fill:red}'), svg('@media (prefers-color-scheme:dark){.a{fill:#fff}}'), svg('.a{fill:red}', '<rect class="a" width="5" height="5"/><circle class="a" cx="20" r="4"/>')]) {
    const data = run(kept, DEFAULTS).data;
    assert.match(data, /<style>/);
    assert.match(data, /id="the-dot"/);
    assert.equal(idsKept(data, DEFAULTS), true, data);
    assert.equal(idsKept(data, { ...DEFAULTS, cleanupIds: false }), false, 'not when ids are kept on purpose');
  }
  // With Styles onto the elements off, the block stays and so do the ids.
  assert.equal(idsKept(run(svg('.a{fill:red}'), { ...DEFAULTS, inlineStyles: false }).data, DEFAULTS), true);
  // No ids left, nothing to say.
  assert.equal(idsKept('<svg xmlns="http://www.w3.org/2000/svg"><style>.a:hover{fill:red}</style><path class="a" d="M0 0h5v5H0z"/></svg>', DEFAULTS), false);
});

test('the config: the preset with overrides, nothing that takes the viewBox', () => {
  const c = config(DEFAULTS);
  assert.equal(c.multipass, true);
  assert.equal(c.floatPrecision, 3);
  assert.deepEqual(c.plugins, [{ name: 'preset-default', params: { overrides: { removeDesc: false } } }]);
  const all = config({ ...DEFAULTS, cleanupIds: false, convertColors: false, inlineStyles: false, keepMeta: false, removeDimensions: true, precision: 9 });
  assert.deepEqual(all.plugins, [{ name: 'preset-default', params: { overrides: { cleanupIds: false, convertColors: false, inlineStyles: false, removeDesc: { removeAny: true } } } }, 'removeTitle', 'removeDimensions']);
  assert.equal(all.floatPrecision, 5);
  assert.equal(config({ ...DEFAULTS, precision: 0 }).floatPrecision, 1);
  assert.ok(!JSON.stringify(all).includes('removeViewBox'));
});

test('broken markup says where; text that isn’t SVG says so', () => {
  assert.deepEqual(run('<svg xmlns="http://www.w3.org/2000/svg"><g></svg>', DEFAULTS).problem, { line: 1, column: 49, reason: 'Unexpected close tag' });
  assert.deepEqual(run('<svg xmlns="http://www.w3.org/2000/svg">\n  <rect width="1"\n</svg>', DEFAULTS).problem?.line, 3);
  assert.equal(run('just some text', DEFAULTS).problem?.reason, 'no <svg> element');
  assert.equal(run('<html><body>hi</body></html>', DEFAULTS).problem?.reason, 'no <svg> element');
  assert.equal(looksLikeSvg('<?xml version="1.0"?>\n<svg>'), true);
  assert.equal(looksLikeSvg('<svgfoo>'), false);
  assert.equal(looksLikeSvg('<SVG viewBox="0 0 1 1">'), true);
});

test('data URIs: URL-encoded the short way, and base64', () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path fill="#121212" d="M0 0h10v10z"/><text>50% – ü</text></svg>';
  const url = dataUriUrl(svg);
  assert.equal(
    url,
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 10'%3E%3Cpath fill='%23121212' d='M0 0h10v10z'/%3E%3Ctext%3E50%25 %E2%80%93 %C3%BC%3C/text%3E%3C/svg%3E",
  );
  assert.equal(decodeURIComponent(url.slice('data:image/svg+xml,'.length)).replace(/'/g, '"'), svg);
  // Markup with single quotes of its own keeps them; its double quotes are escaped instead.
  assert.equal(dataUriUrl(`<svg font-family="'Inter'"/>`), "data:image/svg+xml,%3Csvg font-family=%22'Inter'%22/%3E");
  // An emoji (two UTF-16 halves) is one escape, not an error.
  assert.equal(dataUriUrl('<svg>😀</svg>'), 'data:image/svg+xml,%3Csvg%3E%F0%9F%98%80%3C/svg%3E');
  // Line breaks become spaces.
  assert.equal(dataUriUrl('<svg>\n  <g/>\n</svg>\n'), 'data:image/svg+xml,%3Csvg%3E %3Cg/%3E %3C/svg%3E');
  const b64 = dataUriBase64('<svg>ä</svg>');
  assert.equal(b64, 'data:image/svg+xml;base64,PHN2Zz7DpDwvc3ZnPg==');
  assert.equal(new TextDecoder().decode(Uint8Array.from(atob(b64.split(',')[1]), (c) => c.charCodeAt(0))), '<svg>ä</svg>');
});

test('sizes and savings', () => {
  assert.equal(utf8Size('<svg>ä</svg>'), 13);
  assert.equal(saved(2599, 862), 67);
  assert.equal(saved(100, 120), 0);
  assert.equal(saved(0, 0), 0);
});
