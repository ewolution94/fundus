// F-918's plate: a made-up person's card, the photo field hatched, the lines of name, address and
// e-mail, with the rest of the rows stacked behind it, and how many there can be.
import { c, o, h, rrect, circ, r2, dimH, type Figure } from '../../lib/plate.ts';

const X = 30;
const Y = 30;
const W = 88;
const H = 54;

/** Hatching at 45° inside a box. */
function hatch(x0: number, y0: number, w: number, hh: number, step: number) {
  const x1 = x0 + w;
  const y1 = y0 + hh;
  let d = '';
  for (let k = x0 + y0 + step; k < x1 + y1; k += step) {
    const a = Math.max(x0, k - y1);
    const b = Math.min(x1, k - y0);
    if (b - a > 0.4) d += `M${r2(a)} ${r2(k - a)}L${r2(b)} ${r2(k - b)}`;
  }
  return d;
}

const figure: Figure = () =>
  [
    h(rrect(X + 16, Y - 16, W, H, 3), 0.05), h(rrect(X + 8, Y - 8, W, H, 3), 0.12),
    o(rrect(X, Y, W, H, 3), 0.1, 0.5, null, 'w'),
    c(hatch(X + 8, Y + 9, 24, 30, 3.4), 0.5, 0.25),
    o(`M${X + 8} ${Y + 9}h24v30h-24Z`, 0.45, 0.3),
    o(circ(X + 20, Y + 20, 5), 0.6, 0.2),
    o(`M${X + 12} ${Y + 37}c1.5-5 4.5-7.5 8-7.5s6.5 2.5 8 7.5`, 0.7, 0.2),
    o(`M${X + 40} ${Y + 14}H${X + 78}`, 0.75, 0.2), o(`M${X + 40} ${Y + 24}H${X + 72}`, 0.85, 0.2),
    c(`M${X + 40} ${Y + 34}H${X + 78}M${X + 40} ${Y + 42}H${X + 64}`, 0.95, 0.2),
    dimH(X, X + W, Y + H + 14, '1 – 10 000', { ext: [[X, Y + H], [X + W, Y + H]] }),
  ].join('');
export default figure;
