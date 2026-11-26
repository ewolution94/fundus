// F-112's plate: a letter's lines in construction line, each found line boxed in phantom, one word
// read and underlined bold, and a leader to the languages it reads.
import { c, h, o, rect, leader, type Figure } from '../../lib/plate.ts';

const figure: Figure = () => {
  const lines = [
    [22, 30, 50],
    [22, 46, 60],
    [22, 62, 42],
    [22, 78, 56],
  ] as const;
  return [
    o(rect(12, 14, 80, 94), 0.05, 0.55),
    c(lines.map(([x, y, w]) => `M${x} ${y}H${x + w}`).join(''), 0.15, 0.45),
    ...lines.map(([x, y, w], i) => h(rect(x - 4, y - 6, w + 8, 12), 0.55 + i * 0.08)),
    o('M22 51H52', 0.9, 0.2),
    leader(84, 46, 100, 28, 'DE · EN'),
  ].join('');
};
export default figure;
