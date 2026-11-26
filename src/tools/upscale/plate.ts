// F-113's plate: a 128 px tile with a stepped hill, projection lines out to its 512 px result, where
// the hill runs smooth; the two sizes dimensioned.
import { c, o, ah, rect, circ, head, dimH, type Figure } from '../../lib/plate.ts';

const figure: Figure = () => {
  const proj = 'M40 70L136 14M40 88L136 86M16 70L56 14';
  return [
    c(proj, 0.05, 0.35),
    ah(head(134.3, 15, -30.3) + head(134, 86, 0.6), 0.4),
    o(rect(16, 70, 24, 18), 0.1, 0.35),
    o('M16.5 84h4v-3h4v-3h4v3h4v3h4v-2h3.5', 0.3, 0.3),
    o(rect(56, 14, 80, 72), 0.4, 0.55, null, 'w'),
    o('M56.5 74C68 62 76 50 86 50S104 70 114 70 128 60 135.5 66', 0.75, 0.45),
    o(circ(76, 32, 6), 0.85, 0.25),
    dimH(16, 40, 98, '128', { ext: [[16, 88], [40, 88]], below: true }),
    dimH(56, 136, 98, '512 px', { ext: [[56, 86], [136, 86]], below: true }),
  ].join('');
};
export default figure;
