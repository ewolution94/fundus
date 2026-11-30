// F-306's plate: three noises' spectra over the octaves, white level, pink falling 3 dB an octave,
// brown 6, and the octave they're measured in.
import { c, o, r2, dimH, txt, say, type Figure } from '../../lib/plate.ts';

const [X0, X1, Y0, OCT, BASE] = [18, 116, 28, 14, 98];
/** Height per dB. */
const K = 1.45;

const figure: Figure = (lang) => {
  const y = (perOctave: number) => r2(Y0 + ((X1 - X0) / OCT) * perOctave * K);
  const lines: [number, string][] = [
    [0, say(lang, 'WHITE', 'WEISS')],
    [3, say(lang, 'PINK', 'ROSA')],
    [6, say(lang, 'BROWN', 'BRAUN')],
  ];
  // The octaves, as thin lines under the plot.
  const grid = Array.from({ length: 8 }, (_, i) => `M${r2(X0 + i * OCT)} ${Y0 - 6}V${BASE}`).join('');
  return [
    c(grid, 0.05, 0.35),
    c(`M${X0 - 4} ${BASE}H${X1 + 2}`, 0.1, 0.3),
    ...lines.map(([s, name], i) => o(`M${X0} ${Y0}L${X1} ${y(s)}`, 0.35 + i * 0.18, 0.4, 'linear') + txt(X1 + 4, y(s), name, { a: 'start', b: 'central', at: 1.0 + i * 0.08 })),
    dimH(X0 + OCT * 2, X0 + OCT * 3, BASE + 4, say(lang, '1 OCT', '1 OKT'), { ext: [[X0 + OCT * 2, BASE], [X0 + OCT * 3, BASE]], out: true, below: true }),
  ].join('');
};
export default figure;
