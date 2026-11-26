// F-702's plate: the video's frame in phantom, projection lines down to the smaller frame it's
// encoded at (its picture, its timeline), the size it's under below.
import { c, h, o, f, ah, rect, circ, head, r2, dimH, type Figure } from '../../lib/plate.ts';

// The big frame and the small one, both 16:9.
const [BX, BY, BW, BH] = [16, 8, 128, 72];
const [SX, SY, SW, SH] = [48, 26, 64, 36];

const figure: Figure = () => {
  const corners: [number, number, number, number][] = [
    [BX, BY, SX, SY],
    [BX + BW, BY, SX + SW, SY],
    [BX, BY + BH, SX, SY + SH],
    [BX + BW, BY + BH, SX + SW, SY + SH],
  ];
  // Each projection line stops short of its corner, where its arrowhead's tip is.
  const tip = ([x1, y1, x2, y2]: [number, number, number, number], back: number) => {
    const len = Math.hypot(x2 - x1, y2 - y1);
    return [x2 - ((x2 - x1) / len) * back, y2 - ((y2 - y1) / len) * back];
  };
  const proj = corners.map((k) => {
    const [x, y] = tip(k, 3);
    return `M${k[0]} ${k[1]}L${r2(x)} ${r2(y)}`;
  });
  const heads = corners.map((k) => {
    const [x, y] = tip(k, 1.6);
    return head(x, y, (Math.atan2(k[3] - k[1], k[2] - k[0]) * 180) / Math.PI);
  });
  return [
    h(rect(BX, BY, BW, BH), 0),
    c(proj.join(''), 0.1, 0.35),
    ah(heads.join(''), 0.4),
    o(rect(SX, SY, SW, SH), 0.35, 0.55),
    o(`M${SX + 28} ${SY + 9}V${SY + 23}L${SX + 39} ${SY + 16}Z`, 0.75, 0.3),
    o(`M${SX + 5} ${SY + SH - 5}H${SX + SW - 5}`, 0.85, 0.25),
    f(circ(SX + 22, SY + SH - 5, 1.6), 1),
    dimH(SX, SX + SW, 98, '< 25 MB', { ext: [[SX, SY + SH], [SX + SW, SY + SH]] }),
  ].join('');
};
export default figure;
