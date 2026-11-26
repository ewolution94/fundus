// F-915's plate: a curve as SVGO leaves it: the nodes it took out crossed through, the ones that
// stay drawn as squares with their handles, the viewBox measured underneath (it always stays).
import { c, o, f, rect, circ, r2, dimH, leader, type Figure } from '../../lib/plate.ts';

const P = [
  [20, 84],
  [44, 22],
  [116, 22],
  [140, 84],
];
const at = (t: number) => [0, 1].map((k) => (1 - t) ** 3 * P[0][k] + 3 * (1 - t) ** 2 * t * P[1][k] + 3 * (1 - t) * t * t * P[2][k] + t ** 3 * P[3][k]);
const cross = (x: number, y: number, s = 2.2) => `M${r2(x - s)} ${r2(y - s)}L${r2(x + s)} ${r2(y + s)}M${r2(x - s)} ${r2(y + s)}L${r2(x + s)} ${r2(y - s)}`;
const node = (x: number, y: number) => rect(x - 2.6, y - 2.6, 5.2, 5.2);

const figure: Figure = () => {
  const gone = [0.12, 0.26, 0.38, 0.62, 0.74, 0.88].map((t) => {
    const [x, y] = at(t);
    return cross(x, y);
  });
  return [
    c(`M${P[0][0]} ${P[0][1]}L${P[1][0]} ${P[1][1]}M${P[3][0]} ${P[3][1]}L${P[2][0]} ${P[2][1]}`, 0.05, 0.3),
    f(circ(P[1][0], P[1][1], 1.6) + circ(P[2][0], P[2][1], 1.6), 0.3),
    o(`M${P[0][0]} ${P[0][1]}C${P[1][0]} ${P[1][1]} ${P[2][0]} ${P[2][1]} ${P[3][0]} ${P[3][1]}`, 0.1, 0.6),
    c(gone.join(''), 0.55, 0.3),
    o(node(P[0][0], P[0][1]) + node(P[3][0], P[3][1]), 0.75, 0.25, null, 'w'),
    leader(at(0.26)[0] - 1.6, at(0.26)[1] - 1.6, 38, 34, 'SVGO', { a: 'end' }),
    dimH(P[0][0], P[3][0], 104, 'VIEWBOX', { ext: [[P[0][0], P[0][1] + 2.6], [P[3][0], P[3][1] + 2.6]] }),
  ].join('');
};
export default figure;
