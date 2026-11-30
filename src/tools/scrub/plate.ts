// F-510's plate: a letter with a name in it, the chat bubble it goes to with the name in brackets,
// and the answer's way back, where the placeholder becomes the name again.
import { c, h, o, dl, ah, head, rrect, leader, txt, say, TXT_AT, type Figure } from '../../lib/plate.ts';

/** A placeholder's brackets around a span from x0 to x1 on line y. */
const brackets = (x0: number, x1: number, y: number) => `M${x0 + 2} ${y - 4}H${x0}V${y + 4}H${x0 + 2}M${x1 - 2} ${y - 4}H${x1}V${y + 4}H${x1 - 2}`;

const figure: Figure = (lang) =>
  [
    // The letter, a name on its third line.
    o('M14 14H50L58 22V88H14Z', 0.05, 0.5), o('M50 14V22H58', 0.4, 0.15),
    c('M22 30H50M22 40H44M22 50H28M42 50H50M22 60H48M22 70H40', 0.15, 0.4),
    o('M30.5 50H39.5', 0.55, 0.15),
    // To the chatbot, and back.
    dl('M64 40H80', 0.6), ah(head(84, 40, 0), 0.6),
    dl('M84 72H68', 0.6), ah(head(64, 72, 180), 0.6),
    // The bubble, the name in brackets.
    o('M92 22H140A4 4 0 0 1 144 26V58A4 4 0 0 1 140 62H112L102 72V62H92A4 4 0 0 1 88 58V26A4 4 0 0 1 92 22Z', 0.2, 0.55),
    c('M96 32H134M96 42H102M96 52H126', 0.4, 0.3),
    o(brackets(106, 130, 42), 0.7, 0.25), h('M110 42H126', 0.8),
    leader(118, 46.5, 118, 98, '[PERSON 1]', { a: 'end' }),
    txt(66, 80, say(lang, 'PUT BACK', 'ZURÜCK'), { a: 'start', b: 'hanging', cls: 't t2', at: TXT_AT }),
  ].join('');
export default figure;
