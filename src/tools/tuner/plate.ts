// F-605's plate: a metronome, its pendulum out to one side and the swing it makes, beside a tuning fork.
import { c, h, o, f, cl, r2, rect, circ, leader, type Figure } from '../../lib/plate.ts';

const P = { x: 52, y: 90 };
const ROD = 58;
const SWING = 22;

const figure: Figure = () => {
  const a = (-SWING * Math.PI) / 180;
  const end = [r2(P.x + ROD * Math.sin(a)), r2(P.y - ROD * Math.cos(a))];
  const wx = P.x + ROD * 0.62 * Math.sin(a);
  const wy = P.y - ROD * 0.62 * Math.cos(a);
  const arc = (deg: number, r: number) => [r2(P.x + r * Math.sin((deg * Math.PI) / 180)), r2(P.y - r * Math.cos((deg * Math.PI) / 180))];
  const [s1x, s1y] = arc(-SWING, ROD + 6);
  const [s2x, s2y] = arc(SWING, ROD + 6);
  return [
    cl(`M${P.x} ${P.y + 8}V20`, 0.05),
    o(`M26 104L42 22H62L78 104Z`, 0.1, 0.55),
    o(`M22 104H82`, 0.2, 0.25),
    h(`M${s1x} ${s1y}A${ROD + 6} ${ROD + 6} 0 0 1 ${s2x} ${s2y}`, 0.7),
    o(`M${P.x} ${P.y}L${end[0]} ${end[1]}`, 0.65, 0.25, null, 'bar'),
    o(rect(wx - 4, wy - 3, 8, 6), 0.85, 0.2, null, 'w'),
    f(circ(P.x, P.y, 1.8), 0.9),
    // The fork: two prongs, the U, the stem.
    c('M106 26V72M130 26V72', 0.3, 0.3),
    o('M112 26V66A6 6 0 0 0 124 66V26', 0.45, 0.5),
    o('M118 72V104', 0.8, 0.2, null, 'bar'),
    leader(124, 34, 140, 22, 'A4 440', { a: 'end' }),
    leader(wx - 4, wy, 12, 12, '30–300 BPM'),
  ].join('');
};
export default figure;
