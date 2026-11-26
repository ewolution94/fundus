// F-311's plate: the Markdown on the left (a hash, list dashes, lines), the same text formatted on
// the right (a bold heading, bullets), arrows both ways between them.
import { c, o, f, dl, ah, head, rect, rrect, circ, txt, say, TXT_AT, type Figure } from '../../lib/plate.ts';

const figure: Figure = (lang) =>
  [
    o(rrect(12, 14, 58, 76, 2), 0.05, 0.5), o(rrect(90, 14, 58, 76, 2), 0.15, 0.5),
    // Markdown: # Heading, - one, - two, a paragraph.
    o('M23.5 24L22 34M29.5 24L28 34M19.5 27.5H31M19 30.5H30.5', 0.35, 0.25),
    c('M36 29H58', 0.4, 0.2),
    o('M20 46H24M20 56H24', 0.5, 0.15), c('M28 46H58M28 56H50', 0.5, 0.25),
    c('M20 70H62M20 78H48', 0.55, 0.25),
    // Formatted: the heading bold, the bullets round.
    o('M98 29H126', 0.55, 0.2, null, 'bar'),
    f(circ(100, 46, 1.8) + circ(100, 56, 1.8), 0.7),
    c('M106 46H136M106 56H128', 0.65, 0.25), c('M98 70H140M98 78H126', 0.7, 0.25),
    // Both ways.
    dl('M74 46H84M86 58H76', 0.8), ah(head(87, 46, 0) + head(73, 58, 180), 0.8),
    txt(80, 102, say(lang, 'GFM, BOTH WAYS', 'GFM, HIN UND ZURÜCK'), { b: 'central', at: TXT_AT }),
  ].join('');
export default figure;
