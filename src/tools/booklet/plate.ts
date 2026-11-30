// F-406's plate: the first sheet of an eight-page booklet, landscape, pages 8 and 1 side by side, the
// fold down its middle and the turn that makes it a booklet.
import { c, o, cl, dl, ah, txt, rect, head, say, DIM_AT, TXT_AT, type Figure } from '../../lib/plate.ts';

// A4 landscape: 112 × 79, its fold at x 80.
const [X, Y, W, H] = [24, 18, 112, 79];
const MID = X + W / 2;

const figure: Figure = (lang) =>
  [
    o(rect(X, Y, W, H), 0.05, 0.55),
    c(`M${X + 12} ${Y + 52}H${MID - 12}M${X + 12} ${Y + 58}H${MID - 16}M${X + 12} ${Y + 64}H${MID - 14}`, 0.2, 0.3),
    c(`M${MID + 12} ${Y + 52}H${X + W - 12}M${MID + 12} ${Y + 58}H${X + W - 16}M${MID + 12} ${Y + 64}H${X + W - 14}`, 0.3, 0.3),
    cl(`M${MID} ${Y - 6}V${Y + H + 5}`, 0.45),
    txt(X + W / 4, Y + 30, '8', { cls: 'k', b: 'central', at: 0.7 }),
    txt(X + (3 * W) / 4, Y + 30, '1', { cls: 'k', b: 'central', at: 0.8 }),
    dl(`M${MID + 22} ${Y - 5}C${MID + 14} ${Y - 15} ${MID - 14} ${Y - 15} ${MID - 22} ${Y - 5}`, DIM_AT),
    ah(head(MID - 22, Y - 5, 128), DIM_AT),
    txt(MID, Y + H + 7, say(lang, 'FOLD', 'FALZ'), { b: 'hanging', at: TXT_AT }),
  ].join('');
export default figure;
