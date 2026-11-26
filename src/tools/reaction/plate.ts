// F-806's plate: the field and its bolt, then the time line under it: the change shown, the tap, and
// the milliseconds between.
import { o, c, h, rect, dimH, txt, say, type Figure } from '../../lib/plate.ts';

const figure: Figure = (lang) =>
  [
    o(rect(58, 4, 44, 44), 0.05, 0.5),
    o('M83 12L70 30H79L76 41L90 23H81Z', 0.4, 0.45),
    c('M16 90H144', 0.55, 0.35),
    h('M64 60V96M104 60V96', 0.7),
    o('M64 84V96M104 84V96', 0.8, 0.15, null, 'bar'),
    dimH(64, 104, 74, '212 ms', { ext: [] }),
    txt(80, 112, say(lang, 'MEDIAN OF 5', 'MEDIAN AUS 5'), { at: 1.1 }),
  ].join('');
export default figure;
