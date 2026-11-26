// F-916's plate: eleven steps in a strip from 50 to 950, toned from open to solid, the lightness
// falling across them, and the colour's own step called out.
import { c, o, f, txt, rect, r2, dimH, leader, type Figure } from '../../lib/plate.ts';

const X0 = 18;
const W = 11.27;
const Y = 46;
const H = 30;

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

const figure: Figure = () => {
  const x = (i: number) => X0 + i * W;
  let cells = '';
  for (let i = 1; i < 11; i++) cells += `M${r2(x(i))} ${Y}V${Y + H}`;
  const sparse = [3, 4, 5].map((i) => hatch(x(i), Y, W, H, 4.2)).join('');
  const dense = [6, 7, 8].map((i) => hatch(x(i), Y, W, H, 2.2)).join('');
  const solid = [9, 10].map((i) => rect(x(i), Y, W, H)).join('');
  // Lightness, from near white at 50 to near black at 950.
  const curve = `M${r2(x(0) + W / 2)} 14C${r2(x(4))} 15 ${r2(x(7))} 21 ${r2(x(10) + W / 2)} 30`;
  return [
    c(curve, 0, 0.4),
    o(rect(X0, Y, W * 11, H), 0.05, 0.5),
    c(cells, 0.3, 0.3),
    c(sparse, 0.55, 0.2), c(dense, 0.65, 0.2), f(solid, 0.8),
    o(rect(x(5) - 1.6, Y - 1.6, W + 3.2, H + 3.2), 0.85, 0.2),
    leader(x(5) + W / 2, Y - 1.6, x(5) + W / 2 + 7, 37, '500'),
    dimH(X0, X0 + W * 11, 94, '50 – 950', { ext: [[X0, Y + H], [X0 + W * 11, Y + H]] }),
    txt(X0, 24, 'OKLCH', { a: 'start' }),
  ].join('');
};
export default figure;
