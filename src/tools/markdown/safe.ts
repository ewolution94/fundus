// F-311's sanitising, in the browser only (DOMPurify needs a real DOM). Two kinds: the preview,
// where a picture from anywhere but the text itself loses its address before it reaches the page
// (so nothing is ever fetched) and becomes its alt text; and the output (Copy HTML, the .html page,
// the mail copy), which keeps every picture as written: that's the user's document, opened later.
// Both drop scripts, handlers, styles, forms, media and SVG. Parsing happens in an inert document
// (DOMParser), which loads nothing.

import DOMPurify, { type Config } from 'dompurify';
import { forMail, localPicture, tidy } from './markdown.ts';

const BASE: Config = {
  FORBID_TAGS: ['style', 'form', 'audio', 'video', 'source', 'track', 'picture', 'iframe', 'object', 'embed', 'svg', 'math', 'link', 'meta', 'base'],
  FORBID_ATTR: ['style', 'class', 'id', 'srcset', 'poster', 'background', 'ping', 'action', 'formaction', 'name'],
  // DOMPurify's own list, plus blob: for a picture made in this page.
  ALLOWED_URI_REGEXP: /^(?:(?:(?:f|ht)tps?|mailto|tel|callto|sms|cid|xmpp|matrix|blob):|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i,
};

let preview: ReturnType<typeof DOMPurify> | null = null;
let output: ReturnType<typeof DOMPurify> | null = null;

/** Only marked's task boxes stay of all inputs, and they can't be ticked. */
function boxes(node: Element) {
  if (node.nodeName !== 'INPUT') return;
  if ((node.getAttribute('type') ?? '').toLowerCase() !== 'checkbox') node.remove();
  else node.setAttribute('disabled', '');
}

function previewPurify() {
  if (preview) return preview;
  preview = DOMPurify(window);
  preview.addHook('afterSanitizeAttributes', (node) => {
    if (node.nodeName === 'IMG' && !localPicture(node.getAttribute('src') ?? '')) node.removeAttribute('src');
    boxes(node);
  });
  return preview;
}

function outputPurify() {
  if (output) return output;
  output = DOMPurify(window);
  output.addHook('afterSanitizeAttributes', boxes);
  return output;
}

const body = (html: string) => new DOMParser().parseFromString(`<!doctype html><body>${html}`, 'text/html');

/** The preview's HTML: sanitised, links to a new tab, outside pictures as their alt text. */
export function previewHtml(html: string, noAlt: string): { html: string; replaced: number } {
  const clean = previewPurify().sanitize(html, BASE) as string;
  const doc = body(clean);
  const replaced = tidy(doc.body, doc, noAlt);
  return { html: doc.body.innerHTML, replaced };
}

/** The HTML that leaves the tool: sanitised, otherwise as marked wrote it. */
export function outputHtml(html: string): string {
  return outputPurify().sanitize(html, BASE) as string;
}

/** The same with inline styles, for a mail program or Word. */
export function mailHtml(html: string): string {
  const doc = body(outputHtml(html));
  forMail(doc.body, doc);
  return doc.body.innerHTML;
}

/**
 * Formatted text on the clipboard: HTML and plain text together, so a mail or Word takes the
 * formatting and a plain field the Markdown. Where the clipboard can't take HTML, the old way: a
 * selection of the formatted text, copied. Returns how it went.
 */
export async function copyFormatted(html: string, plain: string): Promise<'formatted' | 'plain' | 'failed'> {
  try {
    if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) throw new Error('no ClipboardItem');
    await navigator.clipboard.write([
      new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([plain], { type: 'text/plain' }),
      }),
    ]);
    return 'formatted';
  } catch {
    // Only sanitised HTML with the text's own pictures reaches the page here.
    const box = document.createElement('div');
    box.contentEditable = 'true';
    box.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;white-space:pre-wrap';
    box.innerHTML = previewHtml(html, 'picture').html;
    document.body.append(box);
    const range = document.createRange();
    range.selectNodeContents(box);
    const sel = getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    sel?.removeAllRanges();
    box.remove();
    if (ok) return 'formatted';
    try {
      await navigator.clipboard.writeText(plain);
      return 'plain';
    } catch {
      return 'failed';
    }
  }
}
