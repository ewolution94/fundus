// F-205's plate: an A4 page, a stamp across it on the page's diagonal (its centre line), the angle
// that makes, and a page number at its foot.
import { c, o, cl, dl, ah, txt, rrect, head, say, DIM_AT, TXT_AT, type Figure } from '../../lib/plate.ts';

// The page: 56 wide, 79 tall (A4's proportion); the stamp turns by its diagonal.
const [X, Y, W, H] = [44, 16, 56, 79];
const ANGLE = (Math.atan2(H, W) * 180) / Math.PI;
const [CX, CY] = [X + W / 2, Y + H / 2];
const R = 12;
const rad = (ANGLE * Math.PI) / 180;

const figure: Figure = (lang) =>
  [
    o(`M${X} ${Y}H${X + W - 14}L${X + W} ${Y + 14}V${Y + H}H${X}Z`, 0.05, 0.5), o(`M${X + W - 14} ${Y}V${Y + 14}H${X + W}`, 0.4, 0.15),
    c(`M${X + 8} ${Y + 22}H${X + 40}M${X + 8} ${Y + 30}H${X + 36}M${X + 8} ${Y + 38}H${X + 42}`, 0.15, 0.35),
    cl(`M${X} ${Y + H}L${X + W} ${Y}`, 0.3),
    `<g transform="rotate(${-ANGLE.toFixed(2)} ${CX} ${CY})">${o(rrect(CX - 23, CY - 7, 46, 14, 2), 0.45, 0.5, null, 'w')}${txt(CX, CY + 0.5, say(lang, 'COPY', 'KOPIE'), { cls: 'k', b: 'central', at: 0.9 })}</g>`,
    txt(X + W - 4, Y + H - 5, '1 / 9', { cls: 't t2', a: 'end', at: 0.95 }),
    dl(`M${X + R} ${Y + H}A${R} ${R} 0 0 0 ${(X + R * Math.cos(rad)).toFixed(2)} ${(Y + H - R * Math.sin(rad)).toFixed(2)}`, DIM_AT),
    ah(head(X + R, Y + H, 90) + head(X + R * Math.cos(rad), Y + H - R * Math.sin(rad), 270 - ANGLE), DIM_AT),
    txt(X - 3, Y + H - 9, `${ANGLE.toFixed(1)}°`, { a: 'end', b: 'central', at: TXT_AT }),
  ].join('');
export default figure;
