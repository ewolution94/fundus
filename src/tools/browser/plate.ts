// F-917's plate: a phone as a page sees it: the viewport measured across and down in CSS pixels,
// the safe area under the island hatched and called out, the pixel ratio noted.
import { c, o, h, f, txt, rrect, r2, dimH, dimV, leader, say, type Figure } from '../../lib/plate.ts';

const X = 50;
const Y = 26;
const W = 42;
const H = 84;
const SX = X + 3;
const SY = Y + 3;
const SW = W - 6;
const SH = H - 6;
const SAFE = 7;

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

const figure: Figure = (lang) => {
  const lines = [0, 1, 2, 3, 4]
    .map((i) => `M${SX + 5} ${SY + SAFE + 9 + i * 9}H${SX + SW - 5 - (i % 2) * 9}`)
    .join('');
  return [
    o(rrect(X, Y, W, H, 6), 0.05, 0.5, null, 'w'),
    o(rrect(SX, SY, SW, SH, 4), 0.35, 0.35),
    c(hatch(SX + 1, SY + 1, SW - 2, SAFE - 1, 2.4), 0.6, 0.25),
    c(`M${SX} ${SY + SAFE}H${SX + SW}`, 0.65, 0.2),
    f(rrect(X + W / 2 - 6, SY + 1.8, 12, 3.4, 1.7), 0.8),
    h(lines, 0.75),
    o(`M${X + W / 2 - 6} ${SY + SH - 3}H${X + W / 2 + 6}`, 0.9, 0.15),
    dimH(SX, SX + SW, 17, '390', { ext: [[SX, Y], [SX + SW, Y]] }),
    dimV(X + W + 9, SY, SY + SH, '844', { ext: [[X + W, SY], [X + W, SY + SH]] }),
    leader(SX + SW - 4, SY + SAFE / 2 + 0.5, 110, 21, say(lang, 'INSETS', 'INSETS')),
    txt(X - 9, Y + H / 2, 'DPR 3', { a: 'end' }),
  ].join('');
};
export default figure;
