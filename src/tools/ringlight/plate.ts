// F-804's plate: the ring light from the front, its light reaching out, the range of colours it gives.
import { o, c, cl, circ, dimH, r2, type Figure } from '../../lib/plate.ts';

const figure: Figure = () => {
  const cx = 80;
  const cy = 50;
  const rays = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * 2 * Math.PI;
    return `M${r2(cx + 36 * Math.cos(a))} ${r2(cy + 36 * Math.sin(a))}L${r2(cx + 43 * Math.cos(a))} ${r2(cy + 43 * Math.sin(a))}`;
  }).join('');
  return [
    cl(`M${cx} 2V98M32 ${cy}H128`, 0.05),
    o(circ(cx, cy, 30), 0.1, 0.6),
    o(circ(cx, cy, 18), 0.35, 0.45),
    c(rays, 0.6, 0.4),
    dimH(36, 124, 108, '2700–6500 K', { below: false }),
  ].join('');
};
export default figure;
