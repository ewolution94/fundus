// F-801's plate: a phone from the front, its screen's touch grid in construction lines, the tick that
// marks a check, and how many checks there are.
import { c, o, f, rrect, circ, leader, say, type Figure } from '../../lib/plate.ts';

const figure: Figure = (lang) => {
  const x = 32;
  const grid = [48, 56, 64].map((gx) => `M${gx} 20V96`).join('') + [32, 44, 56, 68, 80].map((y) => `M${x + 8} ${y}H${x + 40}`).join('');
  return [
    c(grid, 0.05, 0.4),
    o(rrect(x, 8, 48, 104, 6), 0.1, 0.6),
    o(`M${x + 8} 20H${x + 40}V96H${x + 8}Z`, 0.35, 0.4),
    o(`M${x + 18} 103H${x + 30}`, 0.55, 0.15),
    f(circ(x + 24, 14, 1.3), 0.6),
    o(`M${x + 14} 58L${x + 21} 65L${x + 35} 49`, 0.7, 0.35, null, 'bar'),
    leader(x + 35, 49, 92, 32, say(lang, '8 CHECKS', '8 TESTS')),
  ].join('');
};
export default figure;
