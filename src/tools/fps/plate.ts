// F-204's plate: the frames as filmed above, eight of them, every other one struck out in phantom;
// the four that stay below, each twice as wide, over the same length — the rate halved, the clip
// as long as it was.
import { c, h, o, rect, txt, dimH, TXT_AT, type Figure } from '../../lib/plate.ts';

const [X, W] = [16, 128];
const [TOP, BOT, H] = [26, 76, 22];
/** Eight frames above, four below. */
const UP = W / 8;
const DOWN = W / 4;

const figure: Figure = () => {
  const dividers = (y: number, step: number) =>
    Array.from({ length: W / step - 1 }, (_, i) => `M${X + (i + 1) * step} ${y}V${y + H}`).join('');
  // Every other frame above goes: struck out where it stood.
  const gone = [1, 3, 5, 7].map((i) => `M${X + i * UP + 3} ${TOP + 3}L${X + (i + 1) * UP - 3} ${TOP + H - 3}`).join('');
  // The four that stay, each down to the frame it becomes.
  const kept = [0, 2, 4, 6]
    .map((i, j) => `M${X + (i + 0.5) * UP} ${TOP + H}L${X + (j + 0.5) * DOWN} ${BOT}`)
    .join('');
  return [
    c(dividers(TOP, UP), 0, 0.4),
    o(rect(X, TOP, W, H), 0.25, 0.4),
    h(gone, 0.6),
    c(kept, 0.55, 0.35),
    c(dividers(BOT, DOWN), 0.7, 0.3),
    o(rect(X, BOT, W, H), 0.8, 0.4),
    txt(X, TOP - 6, '60 FPS', { a: 'start', at: TXT_AT }),
    txt(X, BOT + H + 14, '30 FPS', { a: 'start', at: TXT_AT }),
    dimH(X, X + W, BOT + H + 18, '10 S', { ext: [[X, BOT + H], [X + W, BOT + H]], lx: X + W - 4, la: 'end' }),
  ].join('');
};
export default figure;
