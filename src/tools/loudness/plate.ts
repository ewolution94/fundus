// F-304's plate: a track's short-term loudness over time, the target it's raised to, by how much.
import { c, h, o, r2, dimV, leader, type Figure } from '../../lib/plate.ts';

const [X0, X1, BASE, LEVEL, TARGET] = [18, 120, 96, 72, 44];

const figure: Figure = () => {
  // The short-term loudness: a quiet track, wandering a few LU around its level.
  let d = '';
  for (let x = X0 + 4, i = 0; x <= X1; x += 2, i++) {
    const y = LEVEL + 5 * Math.sin(x / 6.3) + 3 * Math.sin(x / 2.7 + 1) - (x > 70 && x < 96 ? 6 * Math.sin(((x - 70) / 26) * Math.PI) : 0);
    d += `${i ? 'L' : 'M'}${r2(x)} ${r2(y)}`;
  }
  return [
    c(`M${X0} 22V${BASE}H148`, 0.05, 0.35),
    o(d, 0.3, 0.65, 'linear'),
    h(`M${X0} ${TARGET}H148`, 0.9),
    h(`M${X1 + 4} ${LEVEL}H140`, 0.95),
    dimV(136, TARGET, LEVEL, '+9', { ext: [] }),
    leader(56, TARGET, 66, 28, '−14 LUFS'),
  ].join('');
};
export default figure;
