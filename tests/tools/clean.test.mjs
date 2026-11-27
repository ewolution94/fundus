import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clean, NONE, anyStep, plainQuotes, trimLines, collapseSpaces, removeClutter, looksLikeCode, joinLines, removeEmpty, setCase, removeDuplicates, sortLines } from '../../src/tools/clean/clean.ts';

const on = (steps) => ({ ...NONE, ...steps });

test('curly quotes, dashes and the ellipsis as a keyboard types them', () => {
  assert.deepEqual(plainQuotes('„Hallo“, sagte sie – und ging… “Yes” — it’s ‘fine’'), {
    text: '"Hallo", sagte sie - und ging... "Yes" -- it\'s \'fine\'',
    n: 10,
  });
  assert.deepEqual(plainQuotes('plain "already" - fine'), { text: 'plain "already" - fine', n: 0 });
});

test('trim lines: spaces, tabs and no-break spaces at both ends, counted per line', () => {
  assert.deepEqual(trimLines('  a  \n\tb\nc\n  d　\n'), { text: 'a\nb\nc\nd\n', n: 3 });
});

test('double spaces between words become one; indentation and line ends are not this step’s', () => {
  assert.deepEqual(collapseSpaces('The  quick brown fox   jumps\t\tover'), { text: 'The quick brown fox jumps over', n: 3 });
  assert.deepEqual(collapseSpaces('    indented  word  '), { text: '    indented word  ', n: 1 });
  assert.deepEqual(collapseSpaces('a\n\nb'), { text: 'a\n\nb', n: 0 }, 'line breaks are not spaces to collapse');
});

test('join stray line breaks: wrapped lines into paragraphs, blank lines and list items stay', () => {
  const wrapped = 'This sentence was\nwrapped by an email\nprogram.\n\nA second\nparagraph.\n- one item\n- another\n1. first\n2) second\n';
  assert.deepEqual(joinLines(wrapped), {
    text: 'This sentence was wrapped by an email program.\n\nA second paragraph.\n- one item\n- another\n1. first\n2) second\n',
    n: 3,
  });
  assert.deepEqual(joinLines('Silben-\ntrennung und  \n  mehr'), { text: 'Silbentrennung und mehr', n: 2 }, 'a word split at the line’s end is one again');
});

test('join: a hyphen at the line’s end goes before a small letter, stays before a capital or "und"', () => {
  assert.equal(joinLines('voller Freude, Gemein-\nschaft und Überraschungen').text, 'voller Freude, Gemeinschaft und Überraschungen');
  assert.equal(joinLines('Weihnachts-\nWichteln').text, 'Weihnachts-Wichteln');
  assert.equal(joinLines('E-\nMail').text, 'E-Mail');
  assert.equal(joinLines('the infor-\nmation').text, 'the information');
  assert.equal(joinLines('Ein-\nund Ausgang').text, 'Ein- und Ausgang', 'the hyphen stands for the word’s other half');
  assert.equal(joinLines('pre-\nand post-war').text, 'pre- and post-war');
  assert.equal(joinLines('Seite 3 -\nweiter').text, 'Seite 3 - weiter', 'a dash after a space is no split word');
});

test('remove empty lines, also lines of only spaces; the final break stays', () => {
  assert.deepEqual(removeEmpty('a\n\n  \nb\n\n'), { text: 'a\nb\n', n: 3 });
  assert.deepEqual(removeEmpty('\n\n'), { text: '', n: 2 });
});

test('case: UPPER, lower, Title Case and Sentence case, locale-aware', () => {
  const t = 'the e-mail from o’neil arrived. it’s 3rd in line!\n\nnew paragraph here';
  assert.equal(setCase(t, 'upper').text, 'THE E-MAIL FROM O’NEIL ARRIVED. IT’S 3RD IN LINE!\n\nNEW PARAGRAPH HERE');
  assert.equal(setCase('SHOUTING Words', 'lower').text, 'shouting words');
  assert.equal(setCase(t, 'title').text, 'The E-Mail From O’neil Arrived. It’s 3rd In Line!\n\nNew Paragraph Here');
  assert.equal(setCase('THE FIRST. THE SECOND? «the third»! next\nline', 'sentence').text, 'The first. The second? «the third»! Next\nline');
  assert.equal(setCase('straße', 'upper', 'de').text, 'STRASSE');
  assert.equal(setCase('istanbul', 'upper', 'tr').text, 'İSTANBUL', 'the locale decides');
  assert.equal(setCase('Hello World', 'upper').n, 2, 'counted in words');
  assert.equal(setCase('Hello World', 'title').n, 0);
});

test('duplicate lines: the first stays, blank lines are never duplicates', () => {
  assert.deepEqual(removeDuplicates('b\na\nb\n\nc\na\n\nb\n'), { text: 'b\na\n\nc\n\n', n: 3 });
});

test('sort lines A–Z and Z–A the way the language sorts, numbers inside in order', () => {
  const t = 'Zebra\nÄpfel\napfel\nItem 10\nItem 2\nBirne\n';
  assert.equal(sortLines(t, 'az', 'de').text, 'apfel\nÄpfel\nBirne\nItem 2\nItem 10\nZebra\n');
  assert.equal(sortLines(t, 'za', 'de').text, 'Zebra\nItem 10\nItem 2\nBirne\nÄpfel\napfel\n');
});

test('sort by number: the first number on a line, with either decimal mark; lines without one last', () => {
  const t = 'Milk 1,29 €\nnothing here\nBread 2.10\n-3 below\nRent 1.500\nTea 0,99';
  assert.equal(sortLines(t, 'num', 'de').text, '-3 below\nTea 0,99\nMilk 1,29 €\nBread 2.10\nRent 1.500\nnothing here');
});

test('sorting puts blank lines last and counts the lines that moved', () => {
  assert.deepEqual(sortLines('b\n\na\nc', 'az'), { text: 'a\nb\nc\n', n: 4 });
  assert.equal(sortLines('a\nb\nc', 'az').n, 0, 'in order already');
});

test('the steps run in a fixed order: joining before removing empty lines keeps paragraphs', () => {
  const t = 'One line\nwrapped.\n\nSecond  paragraph\nwrapped too.\n';
  const r = clean(t, on({ join: true, empty: true, spaces: true }));
  assert.equal(r.text, 'One line wrapped.\nSecond paragraph wrapped too.\n');
  assert.deepEqual([r.changes.joined, r.changes.empty, r.changes.spaces], [2, 1, 1]);
});

test('the fixed order: case before duplicates, duplicates before sorting, quotes before sorting', () => {
  const r = clean('banana\nApple\nBANANA\n“cherry”\napple\n', on({ case: 'lower', dupes: true, sort: 'az', quotes: true }));
  assert.equal(r.text, '"cherry"\napple\nbanana\n');
  assert.equal(r.changes.dupes, 2);
  assert.equal(r.changes.quotes, 2);
});

test('trim before joining: no stray spaces at the joints', () => {
  const r = clean('  first line  \n  second line  ', on({ trim: true, join: true }));
  assert.equal(r.text, 'first line second line');
  assert.equal(r.changes.trimmed, 2);
});

test('the sample notes: Windows line breaks out, every step counted', () => {
  const notes = 'Fundus  test notes.\n\n\nThe  quick brown fox   jumps over the lazy dog.\r\nZweite Zeile mit Umlauten: äöü ß.\n“Smart quotes” and an ellipsis…\n';
  const r = clean(notes, on({ trim: true, spaces: true, empty: true, quotes: true }));
  assert.equal(r.text, 'Fundus test notes.\nThe quick brown fox jumps over the lazy dog.\nZweite Zeile mit Umlauten: äöü ß.\n"Smart quotes" and an ellipsis...\n');
  assert.deepEqual(r.changes, { quotes: 3, trimmed: 0, spaces: 3, clutter: 0, stray: 0, joined: 0, empty: 2, cased: 0, dupes: 0, sorted: 0 });
});

test('nothing on, or nothing in: the text as it came (line breaks aside)', () => {
  assert.equal(clean('a\r\nb', NONE).text, 'a\nb');
  const r = clean('', on({ trim: true, empty: true, sort: 'az' }));
  assert.equal(r.text, '');
  assert.equal(Object.values(r.changes).reduce((a, b) => a + b), 0);
});

// Remove clutter: the user's photo of a Christmas party invitation, read by Text from a photo.
const INVITATION = `TEAM ASSETS PRÄSENTIERT °® .
= \\ /
®
Weihnachts-
Wichteln
° eo Ld Ld
Du bist herzlich eingeladen! .
WANN wo BUDGET
03.12.2026 OTTO Campus 15€
Lasst uns gemeinsam eine magische, besinnliche Zeit °
voller Freude, Gemeinschaft und Überraschungen
erleben!
[J
[J
— © © ) © © |
\\ 00 Fr a
\\ = / ü | GN)
Wir freuen uns auf dich!
`;

test('remove clutter: the invitation read from a photo keeps its words, nothing else', () => {
  const r = clean(INVITATION, on({ trim: true, spaces: true, clutter: true }));
  assert.equal(
    r.text,
    `TEAM ASSETS PRÄSENTIERT
Weihnachts-
Wichteln
Du bist herzlich eingeladen!
WANN wo BUDGET
03.12.2026 OTTO Campus 15€
Lasst uns gemeinsam eine magische, besinnliche Zeit
voller Freude, Gemeinschaft und Überraschungen
erleben!
Wir freuen uns auf dich!
`,
  );
  assert.equal(r.changes.clutter, 8, 'eight lines of clutter');
  assert.equal(r.changes.stray, 4, '°®, two lone dots and a ° at a line’s end');
});

test('remove clutter, then join: the invitation as one paragraph, its split word whole', () => {
  const r = clean(INVITATION, on({ trim: true, spaces: true, clutter: true, join: true }));
  assert.ok(r.text.startsWith('TEAM ASSETS PRÄSENTIERT Weihnachts-Wichteln Du bist herzlich eingeladen! WANN wo BUDGET'), r.text);
  assert.ok(!/[°®©|\\[]/.test(r.text), r.text);
});

test('remove clutter before joining: a line of noise between wrapped lines doesn’t end up inside the sentence', () => {
  assert.equal(clean('Lasst uns\n° eo Ld\ngemeinsam feiern', on({ clutter: true, join: true })).text, 'Lasst uns gemeinsam feiern');
});

test('remove clutter: English text from photos (an invoice, a poster)', () => {
  const invoice = 'INVOICE #20391 ©\n| = ~ —\nDate: 14/11/2026\nTotal due: $1,240.00 ®\n,. \' ~~\nee\nThank you for your business!\n| | |';
  assert.deepEqual(removeClutter(invoice), {
    text: 'INVOICE #20391\nDate: 14/11/2026\nTotal due: $1,240.00\nThank you for your business!',
    n: 6,
    lines: 4,
    marks: 2,
  });
  const poster = '» SUMMER SALE «\nUP TO 50 % OFF\n\\ / — ° oo\nin all stores\n* ~ ® ™\nI am in.';
  assert.equal(removeClutter(poster).text, 'SUMMER SALE\nUP TO 50 % OFF\nin all stores\nI am in.');
  const screen = 'Settings\n< Back\nWi-Fi Off >\n© ®\nBluetooth On\n‘ |\nAirplane mode';
  assert.equal(removeClutter(screen).text, 'Settings\nBack\nWi-Fi Off\nBluetooth On\nAirplane mode');
});

test('remove clutter keeps short words, numbers, dates, prices and prose punctuation', () => {
  for (const line of ['Du', 'I am in.', 'wo bist du?', 'a', '12', '03.12.2026', '15€', '5,80 € – 6,20 €', 'Kaffee & Kuchen: 15:30 Uhr', 'z. B. Nr. 4 bzw. 5 %', '2 kg Mehl', '3 x 4', '20 °C', 'Bonjour !', '© 2026 OTTO', '--- IMG_4127.jpg ---']) {
    assert.deepEqual(removeClutter(line), { text: line, n: 0, lines: 0, marks: 0 }, line);
  }
  for (const line of ['° eo Ld Ld', '[J', '— © © ) © © |', '\\ 00 Fr a', '\\ = / ü | GN)', '= \\ /', '®', 'ee', '*** ***']) {
    assert.equal(removeClutter(line).lines, 1, line);
  }
});

test('remove clutter leaves ordinary prose alone, in English and German', () => {
  const en = "Dear Anna, thanks for the photos & the notes from Tuesday's meeting (room 4.12). I'll send the draft by 3 p.m. - promise! Total: 5,80 € or $6.20 incl. tax; see you at 18:30 - A.\nIt's 20 °C outside, so bring a hat… or not. Call +49 170 1234567 / mail anna@example.com, www.example.com.\n\n© 2026 Fundus. All rights reserved.\n";
  const de = 'Hallo zusammen, am Freitag (03.12.) gibt’s um 15:30 Uhr Kaffee & Kuchen – bitte bis Mittwoch zusagen.\nWer kommt: du, ich, er? Danke! Z. B. Nr. 4 oder bzw. 5 %.\n„Ja“, sagte sie. Und dann … nichts.\nEin- und Ausgang: 2 kg Mehl, 5 km weit. Bis morgen :-)';
  for (const t of [en, de]) assert.deepEqual(removeClutter(t), { text: t, n: 0, lines: 0, marks: 0 });
});

test('remove clutter leaves lists, headings and quotes as they are', () => {
  const list = 'Einkaufsliste:\n- Milch\n- 2 kg Mehl\n• Eier\n1. Brot\n2) Butter\n[ ] Käse\n[x] Äpfel\n* Tee\n- a\n\n# Notes\n## Next\n> A quote here\n— Hallo, sagte er.';
  assert.deepEqual(removeClutter(list), { text: list, n: 0, lines: 0, marks: 0 });
});

test('remove clutter leaves code alone, and a fenced block in Markdown', () => {
  const code = 'function add(a, b) {\n  return a + b;\n}\n\nconst doubled = [1, 2, 3].map((n) => n * 2);\n// TODO: more\nif (x === 1) {\n  console.log("ok");\n}\n';
  assert.ok(looksLikeCode(code.split('\n')));
  assert.deepEqual(removeClutter(code), { text: code, n: 0, lines: 0, marks: 0 });
  const md = 'Some text.\n```\nx = 1;\n}\n| |\n```\nMore text.';
  assert.deepEqual(removeClutter(md), { text: md, n: 0, lines: 0, marks: 0 });
  assert.ok(!looksLikeCode(INVITATION.split('\n')), 'the invitation isn’t code');
});

test('remove clutter leaves emoji, text pictographs and emoticons', () => {
  const t = '🎄🎁\nFrohe Weihnachten 🎅\n👍 😀\n❤️\nI ♥ NY\n:-) ;)\n1️⃣ 🇩🇪';
  assert.deepEqual(removeClutter(t), { text: t, n: 0, lines: 0, marks: 0 });
});

test('remove clutter: other scripts are words too, and the final line break stays', () => {
  const t = 'Привет, мир\nΚαλημέρα\n你好世界\n';
  assert.deepEqual(removeClutter(t), { text: t, n: 0, lines: 0, marks: 0 });
  assert.equal(removeClutter('Hallo\n®\n').text, 'Hallo\n');
  assert.equal(removeClutter('®\n').text, '', 'nothing but clutter: nothing left');
});

test('remove clutter is off by default and a step of its own', () => {
  assert.equal(NONE.clutter, false);
  assert.equal(anyStep(NONE), false);
  assert.equal(anyStep(on({ clutter: true })), true);
  assert.equal(clean('Hallo ®', NONE).text, 'Hallo ®');
  assert.equal(clean('Hallo ®', on({ clutter: true })).text, 'Hallo');
});
