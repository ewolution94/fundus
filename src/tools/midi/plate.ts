// F-303's plate: a piano roll over two bars, its octave of keys at the left, the notes drawn on in
// the order they play, one bar dimensioned above and a note held to its length below.
import { c, o, h, f, rect, txt, say, dimH, leader, r2, TXT_AT, type Figure } from '../../lib/plate.ts';

const [KX, KW, TOP, ROW, ROWS, GX, BAR] = [12, 15, 26, 6, 12, 32, 58];
const bottom = TOP + ROW * ROWS;
const beat = BAR / 4;
const rowY = (r: number) => bottom - ROW * (r + 1);
// Rows up from C: F minor's notes, two bars of them. [row, beat, beats]
const NOTES: [number, number, number][] = [
  [5, 0, 2], [8, 0, 1], [0, 1, 1], [3, 2, 1], [8, 3, 1],
  [5, 4, 1], [7, 5, 1], [8, 6, 2], [0, 6, 1], [10, 7, 1],
];
const BLACK = [1, 3, 6, 8, 10];

const figure: Figure = (lang) => {
  const rows = Array.from({ length: ROWS - 1 }, (_, i) => `M${GX} ${rowY(i)}H${GX + 2 * BAR}`).join('');
  const beats = Array.from({ length: 9 }, (_, i) => i).filter((i) => i % 4).map((i) => `M${r2(GX + i * beat)} ${TOP}V${bottom}`).join('');
  const notes = NOTES.map(([r, b, len], i) => o(rect(GX + b * beat + 0.8, rowY(r) + 0.9, len * beat - 1.6, ROW - 1.8), r2(0.45 + i * 0.07), 0.22)).join('');
  return [
    c(`M${KX} ${TOP}H${GX + 2 * BAR}M${KX} ${bottom}H${GX + 2 * BAR}`, 0, 0.4),
    c(rows, 0.1, 0.4),
    h(beats, 0.25),
    o(rect(KX, TOP, KW, ROW * ROWS), 0.1, 0.4),
    o(`M${GX} ${TOP}V${bottom}M${GX + BAR} ${TOP}V${bottom}M${GX + 2 * BAR} ${TOP}V${bottom}`, 0.2, 0.3),
    f(BLACK.map((r) => rect(KX, rowY(r) + 1, KW * 0.62, ROW - 2)).join(''), 0.35),
    notes,
    dimH(GX, GX + BAR, 16, say(lang, '1 BAR', '1 TAKT'), { ext: [[GX, TOP], [GX + BAR, TOP]] }),
    leader(GX + 0.5 * beat, rowY(5) + ROW / 2, GX + 1.4 * beat, bottom + 9, 'F3 · 2 BEATS'.replace('BEATS', say(lang, 'BEATS', 'SCHLÄGE'))),
    txt(KX + KW / 2, bottom + 9, 'C3', { b: 'central', at: TXT_AT }),
  ].join('');
};
export default figure;
