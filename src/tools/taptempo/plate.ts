// F-607's plate: a finger on the tap pad (its beats lit along the front), then the time line under
// it: the taps, the milliseconds between two, and the tempo they make.
import { o, c, f, circ, dimH, leader, txt, say, type Figure } from '../../lib/plate.ts';

const TAPS = [20, 50, 80, 110, 140];

const figure: Figure = (lang) =>
  [
    o('M14 40H74V68H14Z', 0.05, 0.5),
    o('M38 6V34A6 6 0 0 0 50 34V6', 0.35, 0.45, null, 'w'),
    c('M28 28L32.5 32.5M60 28L55.5 32.5', 0.6, 0.15),
    f([26, 38, 50, 62].map((x) => circ(x, 58, 1.8)).join(''), 0.65),
    c('M12 96H148', 0.55, 0.35),
    ...TAPS.map((x, i) => o(`M${x} 88V96`, 0.75 + i * 0.07, 0.12, null, 'bar')),
    dimH(80, 110, 82, '469 ms', { ext: [[80, 88], [110, 88]] }),
    leader(66, 46, 92, 24, '128 BPM'),
    txt(80, 112, say(lang, 'AVERAGE OF 8 GAPS', 'Ø AUS 8 ABSTÄNDEN'), { at: 1.1 }),
  ].join('');
export default figure;
