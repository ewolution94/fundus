import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scrub, find, putBack, ibanOk, luhn, taxIdOk, parseAlso, keyOf, DEFAULT_SWITCHES, LABEL } from '../../src/tools/scrub/scrub.ts';
import { FIRST_NAMES, AMBIGUOUS } from '../../src/tools/scrub/names.ts';

const ALL = { ...DEFAULT_SWITCHES, url: true, date: true };
const hidden = (text, on = DEFAULT_SWITCHES, also = []) => find(text, on, also).map((h) => `${h.kind}:${h.value}`);

// A letter to a tax office, full of what gives its writer away.
const LETTER = `Anna Müller
Musterstraße 12
10115 Berlin

Hamburg, 3. März 2026

Sehr geehrte Frau Dr. Schmidt,

meine Steuer-ID ist 86 095 742 719, bitte überweisen Sie die Erstattung auf
IBAN DE89 3704 0044 0532 0130 00 (BIC COBADEFFXXX). Sie erreichen mich unter 030 1234567 oder
+49 (0)171 234 56 78, per Mail an anna.mueller@example.de.

Meine Kreditkarte 4111 1111 1111 1111 wurde am 01.02.2026 belastet. Mein Kollege Paul Becker
(Hauptstr. 5a, 80331 München) hat das gleiche Problem. Frau Müller aus der Buchhaltung weiß Bescheid,
Projekt Falke auch.

Mit freundlichen Grüßen
Anna Müller
Server: 192.168.1.20, siehe https://example.com/fall?id=42.`;

const EMAIL = `Hi Jennifer,

thanks for the call. Please send the contract to Jennifer O'Brien at jen.obrien@acme.co.uk or call her on +44 20 7946 0958.
Her office is at 221B Baker Street, London NW1 6XE. Our US team (Mr. Jones, (555) 123-4567) sits at 1600 Pennsylvania Avenue NW, Washington, DC 20500.
Card on file: 5500-0000-0000-0004, born March 3rd, 1985. May I ask, will Grace Hopper join? See www.acme.co.uk/team.
Best,
Tom`;

test('the checks: IBAN mod 97, Luhn, the tax ID’s check digit and its digits', () => {
  assert.ok(ibanOk('DE89 3704 0044 0532 0130 00'));
  assert.ok(ibanOk('GB82WEST12345698765432'));
  assert.ok(!ibanOk('DE89 3704 0044 0532 0130 01'), 'one digit off');
  assert.ok(luhn('4111111111111111'));
  assert.ok(luhn('5500000000000004'));
  assert.ok(!luhn('4111111111111112'));
  assert.ok(taxIdOk('86095742719'), 'the Federal Central Tax Office’s example');
  assert.ok(taxIdOk('47036892816'));
  assert.ok(!taxIdOk('86095742718'), 'wrong check digit');
  assert.ok(!taxIdOk('06095742719'), 'never starts with 0');
  assert.ok(!taxIdOk('12345678903'), 'every digit once: not a tax ID');
});

test('the German letter: every kind, numbered by kind, the same value the same placeholder', () => {
  const r = scrub(LETTER, DEFAULT_SWITCHES, ['Projekt Falke']);
  assert.equal(
    r.text,
    `[PERSON 1]
[ADDRESS 1]

Hamburg, 3. März 2026

Sehr geehrte Frau Dr. [PERSON 2],

meine Steuer-ID ist [TAX ID 1], bitte überweisen Sie die Erstattung auf
IBAN [IBAN 1] (BIC COBADEFFXXX). Sie erreichen mich unter [PHONE 1] oder
[PHONE 2], per Mail an [E-MAIL 1].

Meine Kreditkarte [CARD 1] wurde am 01.02.2026 belastet. Mein Kollege [PERSON 3]
([ADDRESS 2]) hat das gleiche Problem. Frau [PERSON 1] aus der Buchhaltung weiß Bescheid,
[TERM 1] auch.

Mit freundlichen Grüßen
[PERSON 1]
Server: [IP 1], siehe https://example.com/fall?id=42.`,
  );
  const by = Object.fromEntries(r.entities.map((e) => [e.placeholder, e]));
  assert.equal(by['[PERSON 1]'].value, 'Anna Müller');
  assert.equal(by['[PERSON 1]'].count, 3, 'twice whole, once as Frau Müller');
  assert.deepEqual(by['[PERSON 1]'].forms, ['Anna Müller', 'Müller']);
  assert.equal(by['[ADDRESS 1]'].value, 'Musterstraße 12, 10115 Berlin', 'on one line for Put back');
  assert.equal(by['[ADDRESS 2]'].value, 'Hauptstr. 5a, 80331 München');
  assert.equal(by['[IBAN 1]'].value, 'DE89 3704 0044 0532 0130 00', 'the BIC after it is not part of it');
  assert.equal(by['[TERM 1]'].value, 'Projekt Falke');
  assert.equal(r.map.get('TAX ID 1'), '86 095 742 719');
});

test('dates and links stay unless switched on', () => {
  const on = scrub(LETTER, ALL).text;
  assert.match(on, /Hamburg, \[DATE 1\]/);
  assert.match(on, /wurde am \[DATE 2\] belastet/);
  assert.match(on, /siehe \[URL 1\]\.$/, 'the full stop after the link stays');
});

test('the English e-mail: names with apostrophes, a British and an American address, Amex-style groups', () => {
  const r = scrub(EMAIL, ALL);
  assert.equal(
    r.text,
    `Hi [PERSON 1],

thanks for the call. Please send the contract to [PERSON 1] at [E-MAIL 1] or call her on [PHONE 1].
Her office is at [ADDRESS 1]. Our US team (Mr. [PERSON 2], [PHONE 2]) sits at [ADDRESS 2].
Card on file: [CARD 1], born [DATE 1]. May I ask, will [PERSON 3] join? See [URL 1].
Best,
[PERSON 4]`,
  );
  assert.equal(r.map.get('PERSON 1'), "Jennifer O'Brien", 'her first name on its own is her too');
  assert.equal(r.map.get('ADDRESS 2'), '1600 Pennsylvania Avenue NW, Washington, DC 20500');
  assert.equal(r.map.get('PHONE 2'), '(555) 123-4567');
});

test('phone numbers as people write them, and what isn’t one', () => {
  for (const n of ['030 1234567', '030/123 456-78', '(030) 1234567', '0171-2345678', '+49 30 12345678', '0049 30 12345678', '+49 (0)30 1234 5678', '+1 (555) 123-4567', '555.123.4567'])
    assert.deepEqual(hidden(`Ruf an: ${n}.`), [`phone:${n}`], n);
  for (const t of ['am 01.10.2026 um 09.30', 'PLZ 01067', 'Version 0.9.1', 'nur 0,99 €', 'Bestellung 2026-11-26']) assert.deepEqual(hidden(t), [], t);
  // 030 1234567 and +49 30 1234567 are one number.
  assert.equal(keyOf('phone', '030 1234567'), keyOf('phone', '+49 30 1234567'));
  const r = scrub('Büro 030 1234567, international +49 30 1234567.', DEFAULT_SWITCHES);
  assert.equal(r.text, 'Büro [PHONE 1], international [PHONE 1].');
});

test('cards need Luhn and their grouping; IBANs their check; IPs v4 and v6', () => {
  assert.deepEqual(hidden('Karte 4111 1111 1111 1112'), [], 'Luhn fails');
  assert.deepEqual(hidden('Amex 3782 822463 10005'), ['card:3782 822463 10005']);
  assert.deepEqual(hidden('IBAN DE89 3704 0044 0532 0130 01'), [], 'checksum fails');
  assert.deepEqual(hidden('Konto GB82WEST12345698765432.'), ['iban:GB82WEST12345698765432']);
  assert.deepEqual(hidden('Host 2001:db8::ff00:42:8329 und fe80::1 und 10.0.0.1.'), ['ip:2001:db8::ff00:42:8329', 'ip:fe80::1', 'ip:10.0.0.1']);
  assert.deepEqual(hidden('Um 12:30:45 Uhr, std::vector, a::b'), [], 'times and C++ aren’t addresses');
});

test('names: titles, particles, double names, and words that only look like names', () => {
  assert.deepEqual(hidden('Gespräch mit Ursula von der Leyen und Karl-Heinz Rummenigge.'), ['person:Ursula von der Leyen', 'person:Karl-Heinz Rummenigge']);
  assert.deepEqual(hidden('Herr Prof. Dr. Weber kommt.'), ['person:Weber']);
  assert.deepEqual(hidden('Hallo Lena, liebe Grüße'), ['person:Lena']);
  assert.deepEqual(hidden('Ob Anna Zeit hat? Paul Simon singt.'), ['person:Anna', 'person:Paul Simon'], 'Zeit is not a surname');
  assert.deepEqual(hidden('Das kostet 5 Mark. Will you come? Im Ernst. Am 3. Jan. 2026'), [], 'everyday words stay');
  assert.deepEqual(hidden('Mark Twain wrote it; Mark knew.'), ['person:Mark Twain', 'person:Mark'], 'an everyday name joins the person found whole');
  assert.deepEqual(hidden('Anna\nDanke'), ['person:Anna'], 'a name doesn’t run over a line break');
  // Two Annas: "Anna" alone could be either, so it's its own.
  const two = scrub('Anna Müller und Anna Schmidt. Anna kommt.', DEFAULT_SWITCHES);
  assert.equal(two.text, '[PERSON 1] und [PERSON 2]. [PERSON 3] kommt.');
});

test('addresses: German streets with and without town, prefix streets, a town after "in"', () => {
  assert.deepEqual(hidden('Wir sind in der Lange Straße 7 zu finden.'), ['address:Lange Straße 7']);
  assert.deepEqual(hidden('Adresse: Am Markt 3, 04109 Leipzig'), ['address:Am Markt 3, 04109 Leipzig']);
  assert.deepEqual(hidden('Er wohnt in 60311 Frankfurt am Main.'), ['address:60311 Frankfurt am Main']);
  assert.deepEqual(hidden('Am Freitag 12 Leute, im Jahr 2026 dann 20000 Menschen.'), [], 'no street, no address');
});

test('words to hide too: any case, whole words, spaced as typed; they join a person they name', () => {
  assert.deepEqual(parseAlso('Müller, Projekt Falke;\n  x \nACME GmbH'), ['Müller', 'Projekt Falke', 'ACME GmbH']);
  const r = scrub('Anna Müller leitet projekt  falke. MÜLLER sagt, Falkenberg nicht.', DEFAULT_SWITCHES, ['Müller', 'Projekt Falke', 'Falke']);
  assert.equal(r.text, '[PERSON 1] leitet [TERM 1]. [PERSON 1] sagt, Falkenberg nicht.');
});

test('switched back on: the value shows, the numbers stay, Put back skips it', () => {
  const first = scrub(LETTER, DEFAULT_SWITCHES);
  const paul = first.entities.find((e) => e.value === 'Paul Becker');
  const r = scrub(LETTER, DEFAULT_SWITCHES, [], new Set([paul.key]));
  assert.match(r.text, /Mein Kollege Paul Becker/);
  assert.match(r.text, /\[ADDRESS 2\]/, 'the next ones keep their numbers');
  assert.equal(r.map.has('PERSON 3'), false);
  assert.equal(r.entities.length, first.entities.length, 'still listed, to switch back');
});

test('Put back: as chatbots write placeholders, bold kept, made-up ones listed', () => {
  const r = scrub(LETTER, DEFAULT_SWITCHES);
  const answer = 'Sehr geehrte **[PERSON 2]**, Ihre IBAN \\[IBAN 1\\] ist notiert. [person 1] wohnt in [Address 1]; PERSON 3 und <PHONE_1> auch. Tax-ID: [TAX_ID 1]. [PERSON 9] ist neu. UPDATE 1 und person 1 bleiben.';
  const back = putBack(answer, r.map);
  assert.equal(
    back.text,
    'Sehr geehrte **Schmidt**, Ihre IBAN DE89 3704 0044 0532 0130 00 ist notiert. Anna Müller wohnt in Musterstraße 12, 10115 Berlin; Paul Becker und 030 1234567 auch. Tax-ID: 86 095 742 719. [PERSON 9] ist neu. UPDATE 1 und person 1 bleiben.',
  );
  assert.equal(back.count, 7);
  assert.deepEqual(back.unknown, ['[PERSON 9]']);
  // Round trip: the clean text put back is the letter again, but for the parts of a name.
  const round = putBack(scrub(EMAIL, ALL).text, scrub(EMAIL, ALL).map).text;
  assert.match(round, /Please send the contract to Jennifer O'Brien at jen\.obrien@acme\.co\.uk/);
});

test('every placeholder label is English, and the name list is a few hundred', () => {
  for (const label of Object.values(LABEL)) assert.match(label, /^[A-Z][A-Z -]+$/);
  assert.ok(FIRST_NAMES.size > 500, `${FIRST_NAMES.size} names`);
  for (const w of AMBIGUOUS) assert.ok(FIRST_NAMES.has(w), w);
});
