// F-309's plate: the video's frame, 16:9, the record in it with the picture as its label, the bars
// under it, and what each is.
import { c, cl, o, f, circ, rect, say, dimH, leader, type Figure } from '../../lib/plate.ts';

const [X, Y, W, H] = [8, 30, 104, 58.5];
const [CX, CY, R] = [X + W / 2, Y + 21, 17];
const BARS = [4, 8, 6, 10, 7, 11, 8, 5, 9, 6, 4, 3];

const figure: Figure = (lang) =>
  [
    cl(`M${CX} ${Y - 6}V${Y + H + 4}M${X - 6} ${CY}H${X + W + 6}`, 0),
    o(rect(X, Y, W, H), 0.05, 0.5),
    o(circ(CX, CY, R), 0.35, 0.4),
    c(circ(CX, CY, R - 3) + circ(CX, CY, R - 5.5), 0.5, 0.35),
    o(circ(CX, CY, R * 0.5), 0.6, 0.3),
    f(circ(CX, CY, 1.2), 0.8),
    ...BARS.map((h, i) => o(`M${CX - 38.5 + i * 7} ${Y + H - 5}V${Y + H - 5 - h}`, 0.65 + i * 0.03, 0.15)),
    dimH(X, X + W, 20, '1920 px', { ext: [[X, Y], [X + W, Y]] }),
    leader(CX + 5, CY - 4, X + W + 4, 42, 'COVER'),
    leader(CX + 10.5, Y + H - 12, CX + 18, 106, say(lang, 'THE SONG', 'DER SONG')),
  ].join('');
export default figure;
