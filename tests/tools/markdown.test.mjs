import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { render, tidy, forMail, page, titleOf, slug, looksLikeHtml, toMarkdown, localPicture } from '../../src/tools/markdown/markdown.ts';

// Turndown's own DOM, so the parts that work on a page's DOM run here too.
const domino = createRequire(import.meta.url)('@mixmark-io/domino');
const dom = (html) => {
  const doc = domino.createDocument(`<!doctype html><html><body><div id="r">${html}</div></body></html>`);
  return { doc, root: doc.getElementById('r') };
};

test('Markdown to HTML, GitHub’s flavour: tables with alignment, task lists, strikethrough, links found in text', () => {
  const html = render('# Plan\n\n- [x] book the room\n- [ ] send ~~the~~ an invite\n\n| Who | Pays |\n|:----|-----:|\n| Anna | 12,50 |\n\nSee https://example.com.');
  assert.match(html, /<h1>Plan<\/h1>/);
  assert.match(html, /<li><input checked="" disabled="" type="checkbox"> book the room<\/li>/);
  assert.match(html, /<del>the<\/del>/);
  assert.match(html, /<th align="left">Who<\/th>/);
  assert.match(html, /<td align="right">12,50<\/td>/);
  assert.match(html, /<a href="https:\/\/example\.com">https:\/\/example\.com<\/a>\./);
  assert.doesNotMatch(render('one\ntwo'), /<br>/, 'a single line break stays in the paragraph');
});

test('the preview’s rules: links in a new tab, pictures only from the text itself', () => {
  const { doc, root } = dom('<a href="https://example.com">x</a><img src="https://example.com/a.png" alt="Logo"><img src="data:image/png;base64,iVBOR" alt="dot"><img src="blob:http://localhost/1" alt="b"><img src="pic.png">');
  assert.equal(tidy(root, doc, 'picture'), 2);
  assert.equal(root.querySelector('a').getAttribute('target'), '_blank');
  assert.equal(root.querySelector('a').getAttribute('rel'), 'noopener noreferrer');
  assert.deepEqual(Array.from(root.querySelectorAll('img')).map((i) => i.getAttribute('alt')), ['dot', 'b']);
  assert.deepEqual(Array.from(root.querySelectorAll('[data-alt]')).map((s) => s.textContent), ['[Logo]', '[picture]']);
  assert.ok(localPicture(' data:image/svg+xml,<svg/>'));
  assert.ok(!localPicture('javascript:alert(1)'));
});

test('for a mail or Word: inline styles, and task boxes as characters', () => {
  const { doc, root } = dom(render('| a | b |\n|---|:-:|\n| 1 | 2 |\n\n- [x] done\n- [ ] open\n\n`x` and\n\n```\ncode\n```\n\n> quote'));
  forMail(root, doc);
  assert.equal(root.querySelector('table').getAttribute('style'), 'border-collapse:collapse');
  assert.match(root.querySelectorAll('td')[1].getAttribute('style'), /border:1px solid #999;padding:4px 8px;text-align:center/);
  assert.equal(root.querySelectorAll('input').length, 0);
  assert.match(root.textContent, /☑ done/);
  assert.match(root.textContent, /☐ open/);
  assert.match(root.querySelector('p code').getAttribute('style'), /monospace/);
  assert.equal(root.querySelector('pre code').getAttribute('style'), null, 'the block has it, not its code');
  assert.match(root.querySelector('blockquote').getAttribute('style'), /border-left/);
});

test('a standalone page: its title and language, escaped', () => {
  const html = page('<h1>A &amp; B</h1>', 'A & <B>', 'de');
  assert.match(html, /^<!doctype html>\n<html lang="de">/);
  assert.match(html, /<title>A &amp; &lt;B&gt;<\/title>/);
  assert.match(html, /<meta charset="utf-8">/);
  assert.match(html, /color-scheme: light dark/);
  assert.match(html, /<body>\n<h1>A &amp; B<\/h1>\n<\/body>/);
});

test('the title and the file name', () => {
  assert.equal(titleOf('Intro text\n\n## Meeting **notes**, 3 May ##\n\n# Later'), 'Meeting notes, 3 May');
  assert.equal(titleOf('Shopping\n========\n- milk'), 'Shopping');
  assert.equal(titleOf('- [ ] call [Anna](https://x.y)\n- milk'), '[ ] call Anna');
  assert.equal(titleOf(''), '');
  assert.equal(slug('Meeting notes, 3 May'), 'meeting-notes-3-may');
  assert.equal(slug('Größe & Maße'), 'grosse-masse');
  assert.equal(slug('***'), '');
});

test('HTML or text: tags that open and close', () => {
  assert.ok(looksLikeHtml('<p>Hello <b>you</b></p>'));
  assert.ok(looksLikeHtml('line<br>next'));
  assert.ok(!looksLikeHtml('a < b and c > d'));
  assert.ok(!looksLikeHtml('# Title\n\n**bold**'));
});

test('HTML to Markdown: headings, emphasis, links, lists, code', () => {
  assert.equal(
    toMarkdown('<h2>Agenda</h2><p>Bring <strong>coffee</strong> and <em>cake</em>, see <a href="https://example.com/x">the plan</a>.</p><ul><li>one</li><li>two<ul><li>two a</li></ul></li></ul><ol><li>first</li></ol><pre><code>npm test\n</code></pre>'),
    '## Agenda\n\nBring **coffee** and *cake*, see [the plan](https://example.com/x).\n\n- one\n- two\n  - two a\n\n1. first\n\n```\nnpm test\n```',
  );
});

test('HTML to Markdown, GitHub’s flavour: tables with alignment and spans, task lists, strikethrough', () => {
  const md = toMarkdown(
    '<table><thead><tr><th align="left">Name</th><th style="text-align: right">Sum</th><th>Note</th></tr></thead><tbody><tr><td>Anna</td><td>12,50</td><td><p>a | b</p></td></tr><tr><td colspan="2">Both</td><td></td></tr></tbody></table><ul><li><input type="checkbox" checked> done</li><li><input type="checkbox"> open</li></ul><p><del>old</del> new</p>',
  );
  assert.equal(md, '| Name | Sum | Note |\n| :--- | ---: | --- |\n| Anna | 12,50 | a \\| b |\n| Both | | |\n\n- [x] done\n- [ ] open\n\n~~old~~ new');
});

test('pasted from Google Docs, Word and Chrome', () => {
  // Google Docs: a bold that isn't around everything, and spans that are bold or italic.
  assert.equal(
    toMarkdown('<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1"><p dir="ltr"><span style="font-weight:700;">Ready</span><span style="font-weight:400;"> for </span><span style="font-style:italic;">Monday</span></p></b>'),
    '**Ready** for *Monday*',
  );
  // Word: list paragraphs with their bullets in spans to ignore, and its empty o:p.
  assert.equal(
    toMarkdown('<p class="MsoListParagraphCxSpFirst"><span style="mso-list:Ignore">·<span>&nbsp;&nbsp;</span></span>Milk<o:p></o:p></p><p class="MsoListParagraphCxSpLast"><span style="mso-list:Ignore">·<span>&nbsp;</span></span>Bread</p><p class="MsoListParagraphCxSpFirst"><span style="mso-list:Ignore">1.<span>&nbsp;</span></span>First</p>'),
    '- Milk\n- Bread\n1. First',
  );
  // Google Docs: every list item a paragraph, headings and a table's first row bold already.
  assert.equal(
    toMarkdown('<b style="font-weight:normal;"><h2><span style="font-weight:700;">Plan</span></h2><ul><li><p><span>one</span></p></li><li><p><span>two</span></p></li></ul><table><tbody><tr><td><p><span style="font-weight:700;">Who</span></p></td></tr><tr><td><p><span style="font-weight:700;">Anna</span></p></td></tr></tbody></table></b>'),
    '## Plan\n\n- one\n- two\n\n| Who |\n| --- |\n| **Anna** |',
  );
  // Chrome: only what's between the fragment marks.
  assert.equal(toMarkdown('<html><body><style>p{}</style><!--StartFragment--><p>Hi <s>there</s></p><!--EndFragment--></body></html>'), 'Hi ~~there~~');
  assert.equal(toMarkdown('   '), '');
});

test('there and back: Markdown to HTML to Markdown keeps a table and a task list', () => {
  const md = '# Plan\n\n| Who | Pays |\n| :--- | ---: |\n| Anna | 12 |\n\n- [x] room\n- [ ] invite\n\n1. first\n2. second\n   - inside';
  assert.equal(toMarkdown(render(md)), md);
});
