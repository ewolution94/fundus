// F-207's plate: a page with its text and a photo; the photo dimensioned at the resolution it's made
// to, a leader from the text, which stays as it was.
import { c, o, rect, scene, dimV, leader, say, type Figure } from '../../lib/plate.ts';

const figure: Figure = (lang) => {
  const s = scene(24, 46, 40, 28);
  return [
    o('M16 8H58L72 22V94H16Z', 0.05, 0.5), o('M58 8V22H72', 0.4, 0.15),
    c('M24 30H54M24 36H62M24 82H60M24 88H48', 0.2, 0.35),
    o(rect(24, 46, 40, 28), 0.3, 0.45), o(s.hill, 0.6, 0.35), o(s.sun, 0.7, 0.25),
    dimV(82, 46, 74, '150 DPI', { ext: [[64, 46], [64, 74]] }),
    leader(62.5, 36, 76, 24, say(lang, 'TEXT KEPT', 'TEXT BLEIBT')),
  ].join('');
};
export default figure;
