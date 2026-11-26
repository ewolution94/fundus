// F-803's plate: a spirit level's vial in section, the bubble between its lines, the reading it gives.
import { o, cl, c, rrect, circ, leader, type Figure } from '../../lib/plate.ts';

const figure: Figure = () =>
  [
    c('M8 84H152', 0.05, 0.35),
    o(rrect(12, 40, 136, 44, 3), 0.1, 0.6),
    o(rrect(36, 52, 88, 20, 10), 0.35, 0.45),
    cl('M80 30V94', 0.5),
    o('M70 50V74M90 50V74', 0.6, 0.2),
    o(circ(80, 62, 6), 0.75, 0.3, null, 'w'),
    leader(84.2, 57.8, 104, 22, '0.0°'),
  ].join('');
export default figure;
