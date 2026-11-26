import { test } from 'node:test';
import assert from 'node:assert/strict';
import { langs, prepScale, turn, turnedSize, greyscale, otsu, darkGrounds, paragraphsOf, pieces, plain, joined, separator, unsureCount, UNSURE } from '../../src/tools/ocr/ocr.ts';

const box = { x0: 0, y0: 0, x1: 10, y1: 10 };
const word = (text, confidence = 95) => ({ text, confidence, bbox: box });

// Tesseract's answer, as it comes: blocks → paragraphs → lines → words, with an empty word and line.
const blocks = [
  {
    paragraphs: [
      { lines: [{ words: [word('Betrag:'), word('1.234,56'), word('€')], bbox: box }, { words: [word('IBAN:'), word('DE89', 40)], bbox: box }] },
      { lines: [{ words: [word(' ')], bbox: box }] },
    ],
  },
  { paragraphs: [{ lines: [{ words: [word('Köln', 70)], bbox: box }] }] },
];

test('the languages: German, English or both', () => {
  assert.deepEqual(langs('deu'), ['deu']);
  assert.deepEqual(langs('eng'), ['eng']);
  assert.deepEqual(langs('both'), ['deu', 'eng']);
});

test('a small screenshot is scaled up (at most 3×), a huge photo down, the rest left', () => {
  assert.equal(prepScale(620, 260), 3);
  assert.equal(prepScale(1080, 900), 2000 / 1080);
  assert.equal(prepScale(2000, 1500), 1);
  assert.equal(prepScale(8000, 6000), 0.5);
});

test('a quarter turn at a time, and the size turns with it', () => {
  assert.equal(turn(0), 90);
  assert.equal(turn(270), 0);
  assert.deepEqual(turnedSize(400, 300, 90), { width: 300, height: 400 });
  assert.deepEqual(turnedSize(400, 300, 180), { width: 400, height: 300 });
});

test('grey: one luma value in all three channels, alpha left', () => {
  const p = greyscale(new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 255, 128]));
  assert.deepEqual([...p], [76, 76, 76, 255, 29, 29, 29, 128]);
});

/** A grey RGBA picture from rows of characters: '#' dark (30), '.' light (240). */
function picture(rows) {
  const width = rows[0].length;
  const out = new Uint8ClampedArray(width * rows.length * 4);
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    const v = ch === '#' ? 30 : 240;
    out.set([v, v, v, 255], (y * width + x) * 4);
  }));
  return { data: out, width, height: rows.length };
}
const asRows = ({ data, width, height }) => Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => (data[(y * width + x) * 4] < 128 ? '#' : '.')).join(''));

test('Otsu: the level between the ink and the ground', () => {
  const { data } = picture(['##......', '........']);
  const t = otsu(data);
  assert.ok(t > 30 && t <= 240, `${t}`);
});

test('light letters on a dark bar turn dark on light, the counter of the o with them; the page below stays', () => {
  const p = picture([
    '##################################',
    '##...##########.....###.#.########',
    '##...##########.###.###.#.########',
    '##...##########.###.###...########',
    '##.....########.....#####.########',
    '##################################',
    '..................................',
    '..##.........####.................',
    '..##.........#..#.................',
    '..####.......####.................',
    '..................................',
    '..................................',
  ]);
  const turned = darkGrounds(p.data, p.width, p.height);
  assert.deepEqual(asRows(p), [
    '..................................',
    '..###..........#####...#.#........',
    '..###..........#...#...#.#........',
    '..###..........#...#...###........',
    '..#####........#####.....#........',
    '..................................',
    '..................................',
    '..##.........####.................',
    '..##.........#..#.................',
    '..####.......####.................',
    '..................................',
    '..................................',
  ]);
  assert.equal(turned, 34 * 6);
});

test('a page of dark text, and a paper on a dark table, are left as they are', () => {
  const page = picture([
    '..............',
    '.##..###..#.#.',
    '.#.#.#....###.',
    '.##..###..#.#.',
    '..............',
  ]);
  const before = page.data.slice();
  assert.equal(darkGrounds(page.data, page.width, page.height), 0);
  assert.deepEqual(page.data, before);
  // The paper is light and inside the dark table, but far too big for a letter: nothing turns.
  const table = picture([
    '############',
    '###......###',
    '###.##.#.###',
    '###......###',
    '############',
    '#.########.#',
    '############',
    '############',
  ]);
  assert.equal(darkGrounds(table.data, table.width, table.height), 0);
  assert.equal(asRows(table)[2], '###.##.#.###', 'the text on the paper keeps its colours');
});

test('the text is put together from the words: spaces, line breaks, a blank line between paragraphs', () => {
  const ps = paragraphsOf(blocks);
  assert.equal(ps.length, 2, 'the empty paragraph is gone');
  const list = pieces(ps);
  assert.equal(plain(list), 'Betrag: 1.234,56 €\nIBAN: DE89\n\nKöln');
  assert.deepEqual(list.filter((p) => p.unsure).map((p) => p.text), ['DE89'], `below ${UNSURE} is unsure`);
  assert.deepEqual(unsureCount(ps), { unsure: 1, words: 6 });
  assert.deepEqual(paragraphsOf(null), []);
});

test('several photos make one text, each after its name', () => {
  const a = pieces(paragraphsOf(blocks));
  const b = [{ text: 'Meeting notes' }];
  assert.equal(plain(joined([{ name: 'a.png', pieces: a }])), plain(a), 'one photo: no names');
  const both = plain(joined([{ name: 'a.png', pieces: a }, { name: 'b.png', pieces: b }]));
  assert.equal(both, `--- a.png ---\n\n${plain(a)}${separator('b.png')}Meeting notes`);
  assert.ok(both.includes('\n\n--- b.png ---\n\n'));
});
