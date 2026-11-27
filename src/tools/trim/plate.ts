// F-701's plate: a strip of film, its frames between the sprocket holes; the two cut edges, the part
// kept bold and the rest in phantom, the key frame near the start (where a cut copies in a moment),
// and the length kept.
import { c, h, o, f, cl, rect, say, dimH, leader, type Figure } from '../../lib/plate.ts';

const [L, R, T, B] = [8, 152, 46, 76];
const [KEY, IN, OUT] = [56, 66, 120];
// The sprocket holes, every 8 units along both edges.
const HOLES = Array.from({ length: 18 }, (_, i) => 12 + i * 8);

const figure: Figure = (lang) => {
  const holes = (keep: boolean) =>
    HOLES.filter((x) => (x > IN && x < OUT) === keep)
      .map((x) => rect(x - 1.5, T + 3, 3, 3) + rect(x - 1.5, B - 6, 3, 3))
      .join('');
  const frames = [32, 56, 80, 104, 128].map((x) => `M${x} ${T + 8}V${B - 8}`).join('');
  return [
    c(`M${L} ${T}H${R}M${L} ${B}H${R}`, 0, 0.4),
    c(frames, 0.1, 0.35),
    h(`M${IN} ${T}H${L}V${B}H${IN}M${OUT} ${T}H${R}V${B}H${OUT}` + holes(false), 0.3),
    o(`M${IN} ${T}H${OUT}M${IN} ${B}H${OUT}`, 0.35, 0.35),
    o(holes(true), 0.55, 0.3),
    cl(`M${KEY} ${T - 8}V${B + 6}`, 0.6),
    o(`M${IN} 34V88M${OUT} 34V88`, 0.75, 0.2),
    f(rect(IN - 2, 34, 4, 7) + rect(OUT - 2, 34, 4, 7), 0.85),
    dimH(IN, OUT, 24, say(lang, '4.5 S', '4,5 S'), { ext: [[IN, 34], [OUT, 34]] }),
    leader(KEY, B + 6, KEY + 3, 100, say(lang, 'KEY FRAME', 'SCHLÜSSELBILD')),
  ].join('');
};
export default figure;
