// F-111's plate: a mug in object lines, the photo around it in phantom going away to a corner of
// checkerboard, and a leader to what the background became: alpha.
import { c, h, o, f, rect, scene, leader, type Figure } from '../../lib/plate.ts';

const figure: Figure = () => {
  const s = scene(16, 16, 100, 84);
  const checker = [rect(16, 16, 8, 8), rect(32, 16, 8, 8), rect(24, 24, 8, 8), rect(16, 32, 8, 8)].join('');
  // The mug: its body with a rounded foot, the rim, the handle.
  const body = 'M48 40V82Q48 90 56 90H74Q82 90 82 82V40';
  const rim = 'M48 40A17 5 0 1 0 82 40A17 5 0 1 0 48 40Z';
  const handle = 'M82 50C95 50 98 58 98 65C98 72 95 80 82 80M82 57C89 57 91 61 91 65C91 69 89 73 82 73';
  return [
    h(rect(16, 16, 100, 84), 0.05),
    c(s.hill, 0.1, 0.4),
    c(s.sun, 0.15, 0.3),
    f(checker, 0.75),
    o(body + 'Z', 0.25, 0.5, null, 'w'),
    o(rim, 0.45, 0.3, null, 'w'),
    o(handle, 0.6, 0.35),
    leader(97, 72, 118, 98, 'ALPHA'),
  ].join('');
};
export default figure;
