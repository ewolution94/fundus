// F-308's plate: a song's waveform over its bar lines, the four bars kept bold between two edges that
// sit on them, and the fade at the end.
import { c, cl, h, o, f, rect, r2, say, dimH, leader, type Figure } from '../../lib/plate.ts';

const [X0, X1, MID, BAR] = [8, 152, 66, 18];
const [IN, OUT] = [X0 + BAR * 2, X0 + BAR * 6];
/** Half the height of a bar's strokes: the kick, then what follows it. */
const AMP = [17, 9, 13, 7];

const figure: Figure = (lang) => {
  const strokes = Array.from({ length: 32 }, (_, i) => {
    const x = X0 + 2.25 + i * 4.5;
    const kept = x > IN && x < OUT;
    // The last bar kept fades out.
    const fade = kept ? Math.min(1, (OUT - x) / BAR) : 1;
    const a = Math.max(1.5, AMP[i % 4] * fade);
    const d = `M${r2(x)} ${r2(MID - a)}V${r2(MID + a)}`;
    const at = r2(0.15 + i * 0.018);
    return kept ? o(d, at, 0.12) : c(d, at, 0.12);
  }).join('');
  const lines = Array.from({ length: 9 }, (_, i) => `M${X0 + i * BAR} 42V90`).join('');
  return [
    c(lines, 0, 0.35),
    cl(`M${X0} ${MID}H${X1}`, 0.05),
    strokes,
    h(`M${OUT - BAR} ${MID - 20}L${OUT} ${MID - 2}`, 0.8),
    o(`M${IN} 36V94M${OUT} 36V94`, 0.75, 0.2),
    f(rect(IN - 2, 36, 4, 7) + rect(OUT - 2, 36, 4, 7), 0.85),
    dimH(IN, OUT, 26, say(lang, '4 BARS', '4 TAKTE'), { ext: [[IN, 36], [OUT, 36]] }),
    leader(X0 + BAR, 88, X0 + BAR + 6, 104, say(lang, 'BAR LINE', 'TAKTSTRICH')),
  ].join('');
};
export default figure;
