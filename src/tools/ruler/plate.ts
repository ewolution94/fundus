// F-802's plate: a bank card laid on the ruler's scale, its long side dimensioned: the ID-1 size the
// ruler is set by.
import { o, h, dl, rrect, dimH, type Figure } from '../../lib/plate.ts';

const figure: Figure = () => {
  // The card at 1.1 units a millimetre: 94.16 × 59.38.
  const x = 24;
  const y = 30;
  const cw = 94.16;
  const ch = 59.38;
  let ticks = '';
  for (let mm = 0; mm <= 120; mm += 5) {
    const tx = 8 + mm * 1.1;
    if (tx > 152) break;
    ticks += `M${Math.round(tx * 100) / 100} 96V${mm % 10 === 0 ? 104 : 100}`;
  }
  return [
    o('M8 96H152', 0.05, 0.4),
    dl(ticks, 0.3),
    h(`M${x} ${y + ch}V96M${x + cw} ${y + ch}V96`, 0.5),
    o(rrect(x, y, cw, ch, 3.5), 0.15, 0.6, null, 'w'),
    o(rrect(x + 10, y + 20, 13, 10, 1.5), 0.55, 0.25),
    dimH(x, x + cw, 22, 'ID-1 · 85.60', { ext: [[x, y], [x + cw, y]] }),
  ].join('');
};
export default figure;
