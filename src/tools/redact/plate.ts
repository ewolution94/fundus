// F-404's plate: a page of text, two of its words under black bars, a leader to what the bars are:
// burned into the picture the page becomes, at the resolution under it.
import { c, o, f, rect, leader, dimH, say, type Figure } from '../../lib/plate.ts';

const figure: Figure = (lang) =>
  [
    o('M24 10H66L80 24V90H24Z', 0.05, 0.5), o('M66 10V24H80', 0.4, 0.15),
    c('M32 32H64M32 40H72M32 48H60M32 56H70M32 64H56M32 72H68M32 80H50', 0.15, 0.4),
    f(rect(42, 36.5, 30, 7), 0.6), f(rect(32, 52.5, 24, 7), 0.72),
    leader(73.5, 40, 88, 28, say(lang, 'BURNED IN', 'IM BILD')),
    dimH(24, 80, 98, '200 DPI', { ext: [[24, 90], [80, 90]], below: true }),
  ].join('');
export default figure;
