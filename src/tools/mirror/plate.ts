// F-805's plate: a hand mirror, its centre line the axis left and right swap about, and the promise.
import { o, cl, dl, ah, ell, head, txt, say, type Figure } from '../../lib/plate.ts';

const figure: Figure = (lang) =>
  [
    cl('M80 4V92', 0.05),
    o(ell(80, 44, 30, 38), 0.1, 0.6),
    o('M80 82V96M66 96H94', 0.45, 0.25),
    o('M64 36L78 22M66 50L86 30', 0.6, 0.3),
    dl('M98 44H118M62 44H42', 1.0),
    ah(head(120, 44, 0) + head(40, 44, 180), 1.0),
    txt(80, 112, say(lang, 'NOTHING RECORDED', 'NICHTS AUFGENOMMEN'), { at: 1.1 }),
  ].join('');
export default figure;
