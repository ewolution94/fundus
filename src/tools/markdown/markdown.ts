// The logic of F-511 Markdown: Markdown to HTML (marked, GitHub's flavour: tables, task lists,
// strikethrough), the rules for what the preview may show (links open in a new tab, pictures only
// from the text itself), the HTML a mail program or Word keeps (inline styles), a standalone .html
// page, and the way back: HTML or formatted text to Markdown (Turndown, with GFM tables, task lists
// and strikethrough of our own, and the wrappers Google Docs and Word add). Sanitising is safe.ts's,
// in the browser. Plain TypeScript with erasable types; the DOM parts take any DOM, so the tests
// run them on Turndown's own (domino).

import { marked } from 'marked';
import TurndownService from 'turndown';

// ── Markdown → HTML ──────────────────────────────────────────────────────────────────────────

/** The HTML for a Markdown text, not yet sanitised. GitHub's flavour; a single line break stays one line. */
export function render(md: string): string {
  return marked.parse(md, { gfm: true, breaks: false, async: false }) as string;
}

/** A picture the preview may show: one carried in the text itself. Anything else would be fetched. */
export const localPicture = (src: string) => /^(data:image\/|blob:)/i.test(src.trim());

/**
 * What the preview may show, on sanitised HTML: links open in a new tab without a way back to this
 * page; a picture from anywhere but the text itself becomes its alt text (never a broken icon, and
 * never a request). Returns how many pictures it replaced.
 */
export function tidy(root: ParentNode, doc: Document, noAlt = 'picture'): number {
  for (const a of Array.from(root.querySelectorAll('a[href]'))) {
    a.setAttribute('target', '_blank');
    a.setAttribute('rel', 'noopener noreferrer');
  }
  let replaced = 0;
  for (const img of Array.from(root.querySelectorAll('img'))) {
    if (localPicture(img.getAttribute('src') ?? '')) continue;
    const span = doc.createElement('span');
    span.setAttribute('data-alt', '');
    span.textContent = `[${(img.getAttribute('alt') ?? '').trim() || noAlt}]`;
    img.replaceWith(span);
    replaced++;
  }
  return replaced;
}

/**
 * For the clipboard: mail programs and Word drop a page's <style>, so tables get their lines, code
 * its typeface and quotes their rule inline; task boxes become ☐ and ☑, which every font has.
 */
export function forMail(root: ParentNode, doc: Document) {
  const style = (sel: string, css: string) => {
    for (const el of Array.from(root.querySelectorAll(sel))) el.setAttribute('style', css + (el.getAttribute('align') ? `;text-align:${el.getAttribute('align')}` : ''));
  };
  style('table', 'border-collapse:collapse');
  style('th', 'border:1px solid #999;padding:4px 8px;font-weight:bold');
  style('td', 'border:1px solid #999;padding:4px 8px');
  style('pre', 'font-family:Menlo,Consolas,monospace;background:#f4f4f4;padding:8px;white-space:pre-wrap');
  style('blockquote', 'border-left:3px solid #bbb;margin:0 0 0 0;padding-left:12px;color:#555');
  for (const el of Array.from(root.querySelectorAll('code'))) if (el.parentElement?.nodeName !== 'PRE') el.setAttribute('style', 'font-family:Menlo,Consolas,monospace;background:#f4f4f4;padding:0 2px');
  for (const box of Array.from(root.querySelectorAll('input[type="checkbox"]'))) box.replaceWith(doc.createTextNode(box.hasAttribute('checked') ? '☑' : '☐'));
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A standalone page: the HTML in a document of its own with a few styles, light and dark. */
export function page(body: string, title: string, lang: string): string {
  return `<!doctype html>
<html lang="${escapeHtml(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
:root { color-scheme: light dark; }
body { max-width: 42rem; margin: 2rem auto; padding: 0 1rem; font: 16px/1.6 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
h1, h2, h3 { line-height: 1.25; }
img { max-width: 100%; }
pre, code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 0.9em; }
pre { padding: 0.75rem; overflow: auto; background: rgb(127 127 127 / 0.12); }
code { background: rgb(127 127 127 / 0.12); padding: 0 0.2em; }
pre code { background: none; padding: 0; }
table { border-collapse: collapse; }
th, td { border: 1px solid rgb(127 127 127 / 0.5); padding: 0.3rem 0.6rem; }
blockquote { margin: 0; padding-left: 1rem; border-left: 3px solid rgb(127 127 127 / 0.5); }
li:has(> input[type="checkbox"]) { list-style: none; }
</style>
</head>
<body>
${body.trim()}
</body>
</html>
`;
}

/** The first heading's words (or the first line's), for the page's title and the file's name. */
export function titleOf(md: string): string {
  const lines = md.split(/\r?\n/);
  const strip = (s: string) =>
    s
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/[*_`~]+/g, '')
      .replace(/<[^>]+>/g, '')
      .trim();
  for (let i = 0; i < lines.length; i++) {
    const atx = /^ {0,3}#{1,6}\s+(.+?)\s*#*\s*$/.exec(lines[i]);
    if (atx) return strip(atx[1]);
    if (i > 0 && /^ {0,3}(=+|-+)\s*$/.test(lines[i]) && lines[i - 1].trim()) return strip(lines[i - 1]);
  }
  const first = lines.map((l) => strip(l.replace(/^\s*([-*+>]|\d+\.)\s+/, ''))).find(Boolean) ?? '';
  return first.length > 60 ? `${first.slice(0, 57).trimEnd()}…` : first;
}

/** A file name from a title: "Meeting notes, 3 May" → "meeting-notes-3-may". */
export function slug(title: string): string {
  return title
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/ß/g, 'ss')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48)
    .replace(/-$/, '');
}

// ── HTML → Markdown ──────────────────────────────────────────────────────────────────────────

/** Whether a typed text is HTML rather than Markdown or plain text: tags that open and close. */
export const looksLikeHtml = (text: string) => /<([a-z][a-z0-9]*)\b[^>]*>/i.test(text) && /<\/[a-z][a-z0-9]*\s*>|<(br|hr|img)\b/i.test(text);

const styleOf = (node: HTMLElement) => (node.getAttribute?.('style') ?? '').toLowerCase();
const cellText = (content: string) => content.trim().replace(/\s*\n+\s*/g, ' ').replace(/\|/g, '\\|');

function columns(table: HTMLElement): number {
  let most = 0;
  for (const row of Array.from(table.querySelectorAll('tr'))) {
    let n = 0;
    for (const cell of Array.from(row.children)) if (cell.nodeName === 'TD' || cell.nodeName === 'TH') n += Math.max(1, Number(cell.getAttribute('colspan')) || 1);
    most = Math.max(most, n);
  }
  return most;
}

const tableOf = (node: HTMLElement) => {
  let el: HTMLElement | null = node;
  while (el && el.nodeName !== 'TABLE') el = el.parentElement;
  return el;
};

/** A cell's alignment, from align="" or text-align, as GFM's rule writes it. */
function rule(cell: Element | undefined): string {
  const how = (cell?.getAttribute('align') ?? /text-align:\s*(\w+)/.exec((cell?.getAttribute('style') ?? '').toLowerCase())?.[1] ?? '').toLowerCase();
  return how === 'center' ? ':---:' : how === 'right' ? '---:' : how === 'left' ? ':---' : '---';
}

let service: TurndownService | null = null;

function turndown(): TurndownService {
  if (service) return service;
  const td = new TurndownService({
    headingStyle: 'atx',
    codeBlockStyle: 'fenced',
    bulletListMarker: '-',
    emDelimiter: '*',
    strongDelimiter: '**',
    blankReplacement: (_content, node) => (node.nodeName === 'TD' || node.nodeName === 'TH' ? ' |' : (node as HTMLElement & { isBlock?: boolean }).isBlock ? '\n\n' : ''),
  });
  td.remove(['style', 'script', 'meta', 'title', 'link', 'head', 'noscript']);
  // Word's lists come as paragraphs with their bullet in a span it marks to ignore.
  td.addRule('wordJunk', {
    filter: (node) => node.nodeName === 'O:P' || /mso-list:\s*ignore/.test(styleOf(node)),
    replacement: () => '',
  });
  td.addRule('wordList', {
    filter: (node) => node.nodeName === 'P' && (/MsoListParagraph/i.test(node.getAttribute('class') ?? '') || /mso-list:\s*l\d/.test(styleOf(node))),
    replacement: (content, node) => {
      const marker = Array.from(node.querySelectorAll('span')).find((s) => /mso-list:\s*ignore/.test(styleOf(s as HTMLElement)))?.textContent?.trim() ?? '';
      const numbered = /^\d+[.)]$/.test(marker) ? `${marker.replace(')', '.')} ` : '- ';
      return `\n${numbered}${content.trim()}\n`;
    },
  });
  // Google Docs wraps everything in a bold that isn't, and marks bold and italic on spans.
  td.addRule('docsWrapper', {
    filter: (node) => node.nodeName === 'B' && /font-weight:\s*(normal|400)/.test(styleOf(node)),
    replacement: (content) => content,
  });
  td.addRule('spanStyle', {
    filter: (node) => node.nodeName === 'SPAN' && /font-weight:\s*(bold|[6-9]00)|font-style:\s*italic|text-decoration[^;]*line-through/.test(styleOf(node)),
    replacement: (content, node) => {
      if (!content.trim()) return content;
      const s = styleOf(node);
      const [, lead, core, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(content)!;
      let out = core;
      if (/text-decoration[^;]*line-through/.test(s)) out = `~~${out}~~`;
      if (/font-style:\s*italic/.test(s)) out = `*${out}*`;
      if (/font-weight:\s*(bold|[6-9]00)/.test(s)) out = `**${out}**`;
      return lead + out + trail;
    },
  });
  // A heading or a table's first row is bold already: Google Docs marks it anyway.
  const inHeadingOrHead = (node: HTMLElement) => {
    for (let el: HTMLElement | null = node.parentElement; el; el = el.parentElement) {
      if (/^H[1-6]$/.test(el.nodeName)) return true;
      if (el.nodeName === 'TR') {
        const table = tableOf(el);
        return !!table && table.querySelector('tr') === el;
      }
    }
    return false;
  };
  td.addRule('quietBold', {
    filter: (node) =>
      (node.nodeName === 'B' || node.nodeName === 'STRONG' || (node.nodeName === 'SPAN' && /font-weight:\s*(bold|[6-9]00)/.test(styleOf(node)) && !/font-style:\s*italic|line-through/.test(styleOf(node)))) &&
      inHeadingOrHead(node),
    replacement: (content) => content,
  });
  // A list item's only paragraph (Google Docs puts every item in one) keeps the list tight.
  td.addRule('itemParagraph', {
    filter: (node) => node.nodeName === 'P' && node.parentElement?.nodeName === 'LI' && Array.from(node.parentElement.children).filter((c) => c.nodeName === 'P').length === 1,
    replacement: (content) => content,
  });
  td.addRule('strikethrough', {
    filter: ['del', 's', 'strike'],
    replacement: (content) => (content.trim() ? `~~${content}~~` : content),
  });
  // One space after a list's marker, as people write it ("- milk", "1. first"), and what's under an
  // item indented to its text, so a nested list stays nested.
  td.addRule('listItem', {
    filter: 'li',
    replacement: (content, node, options) => {
      const parent = node.parentElement;
      let prefix = `${options.bulletListMarker ?? '-'} `;
      if (parent?.nodeName === 'OL') {
        const start = Number(parent.getAttribute('start')) || 1;
        prefix = `${start + Array.from(parent.children).indexOf(node)}. `;
      }
      const body = content.replace(/^\n+/, '').replace(/\n+$/, '\n').replace(/\n/gm, `\n${' '.repeat(prefix.length)}`);
      return prefix + body + (node.nextSibling && !/\n$/.test(body) ? '\n' : '');
    },
  });
  td.addRule('taskItem', {
    filter: (node) => node.nodeName === 'INPUT' && (node.getAttribute('type') ?? '').toLowerCase() === 'checkbox',
    replacement: (_content, node) => (node.hasAttribute('checked') ? '[x] ' : '[ ] '),
  });
  // Tables as GFM's: a row of cells between pipes, the rule under the first row with each
  // column's alignment. A cell spanning columns leaves empty ones after it, so the rows line up.
  td.addRule('tableCell', {
    filter: ['th', 'td'],
    replacement: (content, node) => {
      const span = Math.max(1, Number(node.getAttribute('colspan')) || 1);
      const text = cellText(content);
      return `${text ? ` ${text}` : ''} |` + ' |'.repeat(span - 1);
    },
  });
  td.addRule('tableRow', {
    filter: 'tr',
    replacement: (content, node) => {
      const table = tableOf(node);
      const n = table ? columns(table) : 1;
      const cells = Array.from(node.children).filter((c) => c.nodeName === 'TD' || c.nodeName === 'TH');
      const have = cells.reduce((sum, c) => sum + Math.max(1, Number(c.getAttribute('colspan')) || 1), 0);
      let line = `|${content.replace(/\n/g, ' ')}${' |'.repeat(Math.max(0, n - have))}\n`;
      if (table && table.querySelector('tr') === node) {
        const rules: string[] = [];
        for (const c of cells) for (let k = 0; k < Math.max(1, Number(c.getAttribute('colspan')) || 1); k++) rules.push(rule(c));
        while (rules.length < n) rules.push('---');
        line += `| ${rules.join(' | ')} |\n`;
      }
      return line;
    },
  });
  td.addRule('tableSection', {
    filter: ['thead', 'tbody', 'tfoot'],
    replacement: (content) => content,
  });
  td.addRule('table', {
    filter: 'table',
    replacement: (content) => `\n\n${content.replace(/\n\n+/g, '\n').trim()}\n\n`,
  });
  // A caption has no place in GFM: it goes above, in italics.
  td.addRule('caption', {
    filter: 'caption',
    replacement: (content) => (content.trim() ? `*${content.trim()}*\n\n` : ''),
  });
  service = td;
  return td;
}

/** HTML (pasted formatted text, or typed) as Markdown. */
export function toMarkdown(html: string): string {
  if (!html.trim()) return '';
  // Chrome's clipboard HTML marks the copied part; what's around it is the page's.
  const fragment = /<!--StartFragment-->([\s\S]*)<!--EndFragment-->/.exec(html)?.[1] ?? html;
  return turndown()
    .turndown(fragment)
    .replace(/\n{3,}/g, '\n\n')
    // The box's own space and the one after it in the item.
    .replace(/^(\s*(?:[-*+]|\d+\.)\s+)\[( |x)\][ \t]+/gm, '$1[$2] ')
    // Lines of nothing but spaces are empty; two spaces at a line's end stay (a line break).
    .replace(/^[ \t]+$/gm, '')
    .replace(/(\S)([ \t]+)$/gm, (_m, c: string, sp: string) => (sp.length >= 2 ? `${c}  ` : c))
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
