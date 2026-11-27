// What "fits a phone" means, checked in the page: nothing makes the page wider than the screen, no
// text runs out of a box that clips it, and no two pieces of text sit on top of each other (a long
// value over its label, a button over a caption). Run in the page with `page.evaluate(audit)`; it
// returns the problems as short lines, none when the layout holds.
//
// Left out on purpose: text inside a box that scrolls sideways (a table, a row of tiles), text cut
// with an ellipsis, anything hidden or drawn (SVG), fixed and sticky bars (they float over the page
// by design), and whatever carries data-layout-skip.

export function audit() {
  const width = document.documentElement.clientWidth;
  const main = document.querySelector('main');
  const problems = [];
  if (!main) return problems;
  const scroll = document.documentElement.scrollWidth;
  if (scroll > width + 1) problems.push(`the page is ${scroll} px wide on a ${width} px screen`);

  const name = (el) => {
    const cls = [...el.classList].filter((c) => !c.startsWith('svelte-')).slice(0, 2).map((c) => `.${c}`).join('');
    const text = (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 28);
    return `${el.tagName.toLowerCase()}${cls}${text ? ` “${text}”` : ''}`;
  };
  const floats = (el) => {
    for (let e = el; e && e !== main; e = e.parentElement) {
      const p = getComputedStyle(e).position;
      if (p === 'fixed' || p === 'sticky') return true;
    }
    return false;
  };
  const hidden = (el) => {
    // Skipped content (inside a closed <details>, content-visibility: hidden) keeps its boxes in
    // Chromium but isn't shown.
    if (el.checkVisibility && !el.checkVisibility()) return true;
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.visibility === 'hidden' || s.opacity === '0' || s.display === 'none') return true;
      // The body of a closed <details>: laid out but not shown.
      if (e.parentElement instanceof HTMLDetailsElement && !e.parentElement.open && e.tagName !== 'SUMMARY') return true;
      // Read out only: a box of a pixel, or clipped to nothing.
      if (s.position === 'absolute' && (s.clip !== 'auto' || s.clipPath.startsWith('inset(50%'))) return true;
      const r = e.getBoundingClientRect();
      if (r.width <= 1 || r.height <= 1) return true;
    }
    return false;
  };
  /** What of a box can be seen: cut by every box above it that clips or scrolls. */
  const visible = (el, r) => {
    let { left, right, top, bottom } = r;
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
      const b = e.getBoundingClientRect();
      if (s.overflowX !== 'visible') (left = Math.max(left, b.left)), (right = Math.min(right, b.right));
      if (s.overflowY !== 'visible') (top = Math.max(top, b.top)), (bottom = Math.min(bottom, b.bottom));
    }
    return right - left >= 1 && bottom - top >= 1 ? { left, right, top, bottom, width: right - left, height: bottom - top } : null;
  };
  /** The nearest box that cuts off what sticks out of it sideways, and whether it scrolls instead. */
  const clipper = (el) => {
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const x = getComputedStyle(e).overflowX;
      if (x === 'auto' || x === 'scroll') return { box: e, scrolls: true };
      if (x === 'hidden' || x === 'clip') return { box: e, scrolls: false };
    }
    return null;
  };

  const boxes = [];
  const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.textContent.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
  });
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    if (!el || el.closest('svg, textarea, select, option, script, style, [hidden], [aria-hidden="true"], .sr-only, [data-layout-skip]')) continue;
    if (hidden(el) || floats(el)) continue;
    range.selectNodeContents(node);
    const rects = [...range.getClientRects()].filter((r) => r.width >= 1 && r.height >= 1);
    if (!rects.length) continue;
    const ellipsis = getComputedStyle(el).textOverflow === 'ellipsis';
    const clip = clipper(el);
    for (const r of rects) {
      const seen = visible(el, r);
      if (seen) boxes.push({ node, el, r: seen });
      if (clip?.scrolls) continue;
      const edge = clip ? clip.box.getBoundingClientRect() : { left: 0, right: width };
      if (!ellipsis && (r.right > edge.right + 1 || r.left < edge.left - 1)) {
        problems.push(`${name(el)} runs ${Math.round(Math.max(r.right - edge.right, edge.left - r.left))} px out of ${clip ? name(clip.box) : 'the screen'}`);
        break;
      }
    }
  }

  // Text on text: two text boxes of different nodes that share more than a sliver.
  boxes.sort((a, b) => a.r.top - b.r.top);
  const seen = new Set();
  for (let i = 0; i < boxes.length; i++) {
    const a = boxes[i];
    for (let j = i + 1; j < boxes.length; j++) {
      const b = boxes[j];
      if (b.r.top >= a.r.bottom) break;
      // A figure and the separators drawn inside it, a label and its own hint: one thing.
      if (a.node === b.node || a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w > 2 && h > Math.min(a.r.height, b.r.height) * 0.35) {
        const key = `${name(a.el)}|${name(b.el)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        problems.push(`${name(a.el)} overlaps ${name(b.el)}`);
      }
    }
  }
  return [...new Set(problems)].slice(0, 8);
}
