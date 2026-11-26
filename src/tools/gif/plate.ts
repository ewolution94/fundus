// F-703's plate: the frames a GIF is made of, stacked, the front one with a ball caught mid-hop (its
// earlier places in phantom); the loop it plays on, its width and its frames a second.
import { c, h, o, f, rect, circ, head, txt, dimH, TXT_AT, type Figure } from '../../lib/plate.ts';

const [FX, FY, FW, FH] = [16, 40, 72, 48];
const [DX, DY] = [9, -8];
// Where the ball has been, left to right, and where it is.
const TRAIL: [number, number][] = [
  [28, 79],
  [38, 66],
  [48, 60],
  [58, 66],
];
const BALL: [number, number] = [68, 79];
const [LX, LY, LR] = [130, 58, 13];

const figure: Figure = () => {
  const ground = FY + FH - 5;
  // The loop: most of a circle, its arrowhead at the open end.
  const a0 = (-60 * Math.PI) / 180;
  const a1 = (230 * Math.PI) / 180;
  const p = (a: number) => `${(LX + LR * Math.cos(a)).toFixed(2)} ${(LY + LR * Math.sin(a)).toFixed(2)}`;
  const loop = `M${p(a0)}A${LR} ${LR} 0 1 1 ${p(a1)}`;
  const [ex, ey] = [LX + LR * Math.cos(a1), LY + LR * Math.sin(a1)];
  return [
    h(rect(FX + 2 * DX, FY + 2 * DY, FW, FH), 0),
    c(rect(FX + DX, FY + DY, FW, FH), 0.1, 0.4),
    o(rect(FX, FY, FW, FH), 0.3, 0.45, null, 'w'),
    c(`M${FX + 5} ${ground}H${FX + FW - 5}`, 0.55, 0.25),
    h(TRAIL.map(([x, y]) => circ(x, y - 4, 4)).join(''), 0.7),
    o(circ(BALL[0], BALL[1] - 4, 4), 0.8, 0.3),
    o(loop, 0.7, 0.45),
    // Along the circle at its end: the tangent (230° + 90°), less half the turn under the head.
    f(head(ex, ey, 311, 6, 2.4), 1.15),
    dimH(FX, FX + FW, 100, '480', { ext: [[FX, FY + FH], [FX + FW, FY + FH]], below: false }),
    txt(LX, LY + LR + 9, '15 FPS', { b: 'hanging', at: TXT_AT }),
  ].join('');
};
export default figure;
