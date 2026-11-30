// F-610's plate: a week's row of days, the holiday circled, the one day of leave filled, the arch
// from the holiday over it to the weekend, and the days off it spans.
import { c, h, o, f, rect, circ, leader, dimH, say, type Figure } from '../../lib/plate.ts';

const figure: Figure = (lang) =>
  [
    // Wednesday to Monday, a cell each.
    o(rect(20, 50, 120, 20), 0.05, 0.5), c('M40 50V70M60 50V70M80 50V70M100 50V70M120 50V70', 0.2, 0.3),
    o(circ(50, 60, 5.5), 0.5, 0.25),
    f(rect(63, 53, 14, 14), 0.62),
    h('M83 67L97 53M103 67L117 53', 0.62),
    // The bridge, from the holiday to the end of the weekend.
    o('M40 50Q80 14 120 50', 0.55, 0.45),
    c('M60 50V36.5M80 50V32M100 50V36.5', 0.85, 0.15),
    dimH(40, 120, 18, say(lang, '4 DAYS OFF', '4 TAGE FREI'), { ext: [[40, 50], [120, 50]] }),
    leader(70, 66, 66, 90, say(lang, '1 LEAVE DAY', '1 URLAUBSTAG')),
  ].join('');
export default figure;
