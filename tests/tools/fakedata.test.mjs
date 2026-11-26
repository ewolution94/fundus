import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FIELDS,
  EMAIL_DOMAINS,
  people,
  seeded,
  sfc32,
  hashSeed,
  freshSeed,
  ascii,
  mod97,
  ibanValid,
  germanIban,
  testIban,
  uuidFrom,
  phone,
  birthday,
  ageOn,
  toCsv,
  toJson,
  toSql,
  tableName,
  clampCount,
} from '../../src/tools/fakedata/fakedata.ts';
import { parseCsv } from '../../src/lib/csv.ts';
import { seededWords } from '../../src/lib/random.ts';

const TODAY = new Date(Date.UTC(2026, 10, 26, 12));
const opts = (country = 'de', minAge = 18, maxAge = 80) => ({ country, minAge, maxAge, today: TODAY });

test('IBAN: mod 97 on known IBANs, and the test IBANs pass it', () => {
  // The Bundesbank's example and two from the sample bank statement.
  for (const iban of ['DE89370400440532013000', 'DE02120300000000202051', 'DE44500105175407324931', 'GB82WEST12345698765432', 'DE89 3704 0044 0532 0130 00'])
    assert.equal(ibanValid(iban), true, iban);
  assert.equal(ibanValid('DE89370400440532013001'), false, 'one digit off');
  assert.equal(ibanValid('DE98370400440532013000'), false, 'check digits swapped');
  assert.equal(ibanValid('not an iban'), false);
  assert.equal(germanIban('37040044', '532013000'), 'DE89370400440532013000');
  assert.equal(mod97('3214282912345698765432161182'), 1);
  const words = seededWords(7);
  for (let i = 0; i < 2000; i++) {
    const iban = testIban(words);
    assert.match(iban, /^DE\d{2}0\d{17}$/, 'a German IBAN whose bank code starts with 0');
    assert.equal(ibanValid(iban), true, iban);
  }
});

test('the seed: the same text, the same people; another text, other people', () => {
  const a = people(200, opts(), seeded('fundus'));
  const b = people(200, opts(), seeded('fundus'));
  assert.deepEqual(a, b);
  const c = people(200, opts(), seeded('fundus2'));
  assert.notDeepEqual(a.map((p) => p.uuid), c.map((p) => p.uuid));
  // More rows keep the first ones; a field set doesn't change who they are.
  assert.deepEqual(people(50, opts(), seeded('fundus')), a.slice(0, 50));
  // sfc32 itself, worked by hand from PractRand's reference for a, b, c = 1, 2, 3 and the counter at 4:
  // a + b + counter, then a = b ^ b >> 9, b = c + c << 3, c = rotl(c, 21) + that.
  const w = sfc32(1, 2, 3, 4);
  assert.deepEqual([w(), w(), w()], [7, 34, 56623200]);
  assert.deepEqual(hashSeed('a'), hashSeed('a'));
  assert.notDeepEqual(hashSeed('a'), hashSeed('b'));
  assert.match(freshSeed(), /^[0-9a-f]{32}$/);
  assert.notEqual(freshSeed(), freshSeed());
});

test('e-mail only at example.com, .org and .net, each address once', () => {
  const rows = people(3000, opts('uk'), seeded('mail'));
  const seen = new Set();
  const domains = new Set();
  for (const r of rows) {
    const [local, domain] = r.email.split('@');
    assert.ok(EMAIL_DOMAINS.includes(domain), r.email);
    assert.match(local, /^[a-z0-9]+\.[a-z0-9]+\d*$/);
    assert.ok(!seen.has(r.email), `twice: ${r.email}`);
    seen.add(r.email);
    domains.add(domain);
  }
  assert.equal(domains.size, 3);
  assert.equal(new Set(rows.map((r) => r.username)).size, rows.length, 'usernames once too');
  assert.equal(ascii('Jürgen'), 'juergen');
  assert.equal(ascii('O’Brien'), 'obrien');
  assert.equal(ascii('Søren'), 'soeren');
  assert.equal(ascii('von Berg'), 'vonberg');
  assert.equal(ascii('Popović'), 'popovic');
});

test('phone numbers stay in the ranges that ring nobody', () => {
  const words = seededWords(3);
  for (let i = 0; i < 3000; i++) {
    const uk = phone('uk', words);
    const m = uk.match(/^07700 900(\d{3})$|^020 7946 0(\d{3})$/);
    assert.ok(m, uk);
    const us = phone('us', words, '312');
    const n = us.match(/^\(312\) 555-01(\d{2})$/);
    assert.ok(n, us);
    const de = phone('de', words);
    assert.match(de, /^030 0\d{7}$/);
  }
  // Both UK ranges turn up.
  const both = new Set(Array.from({ length: 50 }, () => phone('uk', words).slice(0, 3)));
  assert.deepEqual([...both].sort(), ['020', '077']);
  for (const r of people(500, opts('us'), seeded('us'))) assert.match(r.phone, /^\(\d{3}\) 555-01\d{2}$/);
});

test('addresses, birthdays in the age range, UUIDs, companies', () => {
  const de = people(500, opts('de', 30, 40), seeded('addr'));
  for (const r of de) {
    assert.match(r.postcode, /^\d{5}$/);
    assert.match(r.house_number, /^\d{1,3}[ab]?$/);
    const age = ageOn(r.birthday, TODAY);
    assert.ok(age >= 30 && age <= 40, `${r.birthday} is ${age}`);
    assert.match(r.uuid, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    assert.match(r.company, / (GmbH|AG|GmbH & Co\. KG|KG|UG \(haftungsbeschränkt\)|e\. K\.)$/);
  }
  assert.ok(de.some((r) => r.city === 'Berlin' || r.city === 'Hamburg' || r.city === 'München'));
  for (const r of people(300, opts('uk'), seeded('uk'))) assert.match(r.postcode, /^[A-Z]{1,2}\d{1,2} \d[ABD-HJLNP-UW-Z]{2}$/);
  for (const r of people(300, opts('us'), seeded('us'))) {
    assert.match(r.postcode, /^\d{5}$/);
    assert.match(r.city, /, [A-Z]{2}$/);
  }
  // The edges of the age range are reached, never passed: 18 today, and a day short of 81.
  const words = seededWords(11);
  let youngest = 200;
  let oldest = 0;
  for (let i = 0; i < 20000; i++) {
    const age = ageOn(birthday(TODAY, 18, 80, words), TODAY);
    youngest = Math.min(youngest, age);
    oldest = Math.max(oldest, age);
  }
  assert.equal(youngest, 18);
  assert.equal(oldest, 80);
  assert.equal(birthday(TODAY, 0, 0, () => 0), '2025-11-27');
  assert.match(uuidFrom(seededWords(1)), /^[0-9a-f-]{36}$/);
});

test('out: CSV with the separator, JSON, and SQL with quotes doubled', () => {
  const rows = people(3, opts('uk'), seeded('out'));
  rows[1].last_name = "O'Connor";
  rows[2].company = 'Bright; "Media", Ltd';
  const fields = ['id', 'first_name', 'last_name', 'company'];
  const csv = toCsv(rows, fields, ';');
  const parsed = parseCsv(csv, ';').rows.filter((r) => r.length > 1);
  assert.deepEqual(parsed[0], fields);
  assert.equal(parsed.length, 4);
  assert.equal(parsed[3][3], 'Bright; "Media", Ltd');
  assert.ok(csv.endsWith('\n') && !csv.includes('\r'));
  assert.equal(toCsv(rows, ['id'], ',').split('\n')[0], 'id');
  const json = JSON.parse(toJson(rows, fields));
  assert.deepEqual(Object.keys(json[0]), fields);
  assert.equal(json[0].id, 1);
  assert.equal(json[1].last_name, "O'Connor");
  const sql = toSql(rows, fields, 'people');
  const lines = sql.trim().split('\n');
  assert.equal(lines.length, 3);
  assert.match(lines[0], /^INSERT INTO people \(id, first_name, last_name, company\) VALUES \(1, '[^']+', '[^']+', '[^']+'\);$/);
  assert.ok(lines[1].includes("'O''Connor'"));
  assert.equal(tableName('My People-List'), 'my_people_list');
  assert.equal(tableName('2026'), 't_2026');
  assert.equal(tableName(''), 'people');
  assert.equal(tableName('Kunden; DROP TABLE x'), 'kunden_drop_table_x');
});

test('how many: 1 to 10,000', () => {
  assert.deepEqual(clampCount(100), { n: 100, clamped: false });
  assert.deepEqual(clampCount(0), { n: 1, clamped: true });
  assert.deepEqual(clampCount(25000), { n: 10000, clamped: true });
  assert.deepEqual(clampCount(NaN), { n: 1, clamped: true });
  assert.equal(people(10000, opts(), seeded('big')).length, 10000);
  assert.deepEqual(FIELDS.slice(0, 3), ['id', 'first_name', 'last_name']);
});
