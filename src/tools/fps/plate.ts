// F-204's plate: four frames as filmed above, a second long; the same four below, each twice as
// wide, so they run over two — none added, each shown for longer.
import { c, dimH, h, o, rect, type Figure } from '../../lib/plate.ts';

const X = 16;
const [TOP, BOT, H] = [28, 68, 24];
/** A frame's width as filmed, and slowed down. */
const [UP, DOWN] = [16, 32];

const figure: Figure = () => {
  const dividers = (y: number, w: number) => [1, 2, 3].map((i) => `M${X + i * w} ${y}V${y + H}`).join('');
  // Each frame opens out to the wider one under it.
  const fan = [0, 1, 2, 3, 4].map((i) => `M${X + i * UP} ${TOP + H}L${X + i * DOWN} ${BOT}`).join('');
  return [
    c(dividers(TOP, UP), 0, 0.4),
    o(rect(X, TOP, 4 * UP, H), 0.25, 0.4),
    h(fan, 0.55),
    c(dividers(BOT, DOWN), 0.7, 0.3),
    o(rect(X, BOT, 4 * DOWN, H), 0.8, 0.4),
    dimH(X, X + 4 * UP, TOP - 8, '1 S', { ext: [[X, TOP], [X + 4 * UP, TOP]] }),
    dimH(X, X + 4 * DOWN, BOT + H + 18, '2 S', { ext: [[X, BOT + H], [X + 4 * DOWN, BOT + H]] }),
  ].join('');
};
export default figure;
