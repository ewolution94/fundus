// F-611's plate: the sun's arc over the horizon from sunrise to sunset, the sun at its height at
// noon on the centre line, the moon's crescent, the daylight between rise and set.
import { c, h, o, cl, circ, leader, dimH, say, type Figure } from '../../lib/plate.ts';

const figure: Figure = (lang) =>
  [
    o('M8 74H152', 0.05, 0.4), c('M20 80H140M36 86H124', 0.15, 0.3),
    h('M28 74C40 22 120 22 132 74', 0.4),
    cl('M80 20V82', 0.3),
    o(circ(80, 35, 6), 0.45, 0.3, null, 'w'),
    c('M80 23V25.5M71.5 26.5L73.3 28.3M88.5 26.5L86.7 28.3M68 35H70.5M89.5 35H92', 0.7, 0.15),
    o('M134 14A6 6 0 0 0 143 23A9 9 0 1 1 134 14Z', 0.55, 0.35),
    dimH(28, 132, 100, say(lang, 'DAYLIGHT', 'TAGESLICHT'), { ext: [[28, 74], [132, 74]] }),
    leader(86, 35, 104, 50, say(lang, 'NOON', 'MITTAG'), { a: 'start' }),
  ].join('');
export default figure;
