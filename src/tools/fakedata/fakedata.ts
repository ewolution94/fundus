// Test data: made-up people that can't reach anyone. Plain TypeScript with erasable types and no
// DOM, so the tests run it in node.
//
// - Every draw is a fair whole number (lib/random.ts's fairInt: rejection, never a scaled float) from
//   a seeded sfc32. The seed is the one typed, or 128 bits from the browser's crypto when it's blank,
//   so the same seed gives the same people, and a blank one new people each time.
// - Every field of a person is drawn, in a fixed order, whichever fields are shown: switching one off
//   or on, or asking for more rows, leaves the people as they were.
// - Nothing reaches a real inbox, phone or account: e-mail only at example.com, .org and .net
//   (reserved by RFC 2606); phone numbers in ranges set aside for fiction (UK: Ofcom's drama numbers;
//   US: 555-0100 to 555-0199) or, in Germany, which has none, a Berlin number whose own part starts
//   with 0 (that's the trunk prefix, so it can't be given out); IBANs that pass the check digits but
//   carry a German bank code starting with 0, which no bank has (the first digit is the clearing
//   area, 1 to 8).

import { fairInt, type WordSource } from '../../lib/random.ts';
import { writeCsv, type Separator } from '../../lib/csv.ts';
import { FIRST_DE, LAST_DE, FIRST_EN, LAST_EN, STREETS_DE, STREETS_UK, STREETS_US, CITIES_DE, CITIES_UK, CITIES_US, COMPANY_DE, COMPANY_EN } from './data.ts';

export const FIELDS = ['id', 'first_name', 'last_name', 'email', 'phone', 'street', 'house_number', 'postcode', 'city', 'birthday', 'username', 'uuid', 'company', 'iban'] as const;
export type Field = (typeof FIELDS)[number];
export type Country = 'de' | 'uk' | 'us';

export type Person = { id: number } & Record<Exclude<Field, 'id'>, string>;

export const MAX_ROWS = 10_000;
export const EMAIL_DOMAINS = ['example.com', 'example.org', 'example.net'];

// ── Seeds ──────────────────────────────────────────────────────────────────────────────

/** cyrb128: a text to four 32-bit words, to seed sfc32 with. */
export function hashSeed(text: string): [number, number, number, number] {
  let h1 = 1779033703;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;
  for (let i = 0; i < text.length; i++) {
    const k = text.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4;
  h2 ^= h1;
  h3 ^= h1;
  h4 ^= h1;
  return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
}

/** sfc32 (Chris Doty-Humphrey's Small Fast Counting generator): 32-bit words from four. */
export function sfc32(a: number, b: number, c: number, d: number): WordSource {
  return () => {
    a |= 0;
    b |= 0;
    c |= 0;
    d |= 0;
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return t >>> 0;
  };
}

/** Words from a seed text: the same text, the same words. */
export function seeded(text: string): WordSource {
  const words = sfc32(...hashSeed(text));
  for (let i = 0; i < 15; i++) words();
  return words;
}

/** A new seed from the browser's crypto (128 bits, as hex), for when none is typed. */
export function freshSeed(): string {
  return [...crypto.getRandomValues(new Uint32Array(4))].map((w) => w.toString(16).padStart(8, '0')).join('');
}

// ── Pieces ─────────────────────────────────────────────────────────────────────────────

const pickFrom = <T>(list: readonly T[], words: WordSource): T => list[fairInt(list.length, words)];
const digits = (n: number, words: WordSource) => Array.from({ length: n }, () => String(fairInt(10, words))).join('');

/** Letters and digits only, for an address or a login: Jürgen → juergen, O’Brien → obrien. */
export function ascii(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/ø/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/ł/g, 'l')
    .replace(/ı/g, 'i')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

/** The remainder of a long run of digits divided by 97. */
export function mod97(digitsText: string): number {
  let r = 0;
  for (const ch of digitsText) r = (r * 10 + ch.charCodeAt(0) - 48) % 97;
  return r;
}

/** An IBAN passes when its rearranged digits leave 1 (ISO 13616). */
export function ibanValid(iban: string): boolean {
  const s = iban.replace(/\s+/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{1,30}$/.test(s)) return false;
  const moved = s.slice(4) + s.slice(0, 4);
  const asDigits = [...moved].map((ch) => (/\d/.test(ch) ? ch : String(ch.charCodeAt(0) - 55))).join('');
  return mod97(asDigits) === 1;
}

/** A German IBAN for a bank code and account number, with its check digits. */
export function germanIban(bankCode: string, account: string): string {
  const bban = bankCode + account.padStart(10, '0');
  const check = 98 - mod97(`${bban}131400`);
  return `DE${String(check).padStart(2, '0')}${bban}`;
}

/** A test IBAN: the bank code starts with 0, which no German bank code does. */
export const testIban = (words: WordSource) => germanIban(`0${digits(7, words)}`, digits(10, words));

/** A UUID v4 from the words. */
export function uuidFrom(words: WordSource): string {
  const bytes = new Uint8Array(16);
  for (let i = 0; i < 16; i += 4) {
    const w = words();
    bytes[i] = w >>> 24;
    bytes[i + 1] = (w >>> 16) & 255;
    bytes[i + 2] = (w >>> 8) & 255;
    bytes[i + 3] = w & 255;
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** A phone number that can't ring anyone. */
export function phone(country: Country, words: WordSource, areaCode = '212'): string {
  if (country === 'uk') return fairInt(2, words) ? `07700 900${digits(3, words)}` : `020 7946 0${digits(3, words)}`;
  if (country === 'us') return `(${areaCode}) 555-01${digits(2, words)}`;
  return `030 0${digits(7, words)}`;
}

const UK_LETTERS = 'ABDEFGHJLNPQRSTUWXYZ';

/** A birthday between `minAge` and `maxAge` years old on `today`, as YYYY-MM-DD. */
export function birthday(today: Date, minAge: number, maxAge: number, words: WordSource): string {
  const y = today.getUTCFullYear();
  const m = today.getUTCMonth();
  const d = today.getUTCDate();
  // The oldest is a day short of maxAge + 1; the youngest turned minAge today.
  const earliest = Date.UTC(y - maxAge - 1, m, d + 1);
  const latest = Date.UTC(y - minAge, m, d);
  const days = Math.round((latest - earliest) / 86_400_000);
  return new Date(earliest + fairInt(days + 1, words) * 86_400_000).toISOString().slice(0, 10);
}

/** Whole years from a birthday to a day. */
export function ageOn(birth: string, today: Date): number {
  const [by, bm, bd] = birth.split('-').map(Number);
  const y = today.getUTCFullYear();
  const before = today.getUTCMonth() + 1 < bm || (today.getUTCMonth() + 1 === bm && today.getUTCDate() < bd);
  return y - by - (before ? 1 : 0);
}

// ── People ─────────────────────────────────────────────────────────────────────────────

export interface Options {
  country: Country;
  minAge: number;
  maxAge: number;
  /** The day birthdays count back from. */
  today: Date;
}

/** `count` made-up people, the same ones for the same words. */
export function people(count: number, options: Options, words: WordSource): Person[] {
  const { country } = options;
  const minAge = Math.max(0, Math.min(options.minAge, options.maxAge));
  const maxAge = Math.min(120, Math.max(options.minAge, options.maxAge));
  const firsts = country === 'de' ? FIRST_DE : FIRST_EN;
  const lasts = country === 'de' ? LAST_DE : LAST_EN;
  const mails = new Set<string>();
  const logins = new Set<string>();
  const unique = (base: string, seen: Set<string>) => {
    let name = base;
    for (let k = 2; seen.has(name); k++) name = `${base}${k}`;
    seen.add(name);
    return name;
  };
  const out: Person[] = [];
  for (let i = 0; i < count; i++) {
    const first = pickFrom(firsts, words);
    const last = pickFrom(lasts, words);
    const f = ascii(first) || 'anna';
    const l = ascii(last) || 'muster';
    const domain = pickFrom(EMAIL_DOMAINS, words);
    const local = unique(`${f}.${l}`, mails);
    const style = fairInt(3, words);
    const year = String(10 + fairInt(90, words));
    const login = unique(style === 0 ? `${f}${l[0]}${year}` : style === 1 ? `${f[0]}${l}` : `${f}_${l}`, logins);
    let street: string;
    let house: string;
    let postcode: string;
    let city: string;
    let area = '212';
    if (country === 'de') {
      street = pickFrom(STREETS_DE, words);
      house = String(1 + fairInt(150, words)) + (fairInt(10, words) === 0 ? 'ab'[fairInt(2, words)] : '');
      [city, postcode] = pickFrom(CITIES_DE, words);
    } else if (country === 'uk') {
      street = pickFrom(STREETS_UK, words);
      house = String(1 + fairInt(200, words));
      const [town, district] = pickFrom(CITIES_UK, words);
      city = town;
      postcode = `${district} ${fairInt(10, words)}${UK_LETTERS[fairInt(UK_LETTERS.length, words)]}${UK_LETTERS[fairInt(UK_LETTERS.length, words)]}`;
    } else {
      street = pickFrom(STREETS_US, words);
      house = String(100 + fairInt(9900, words));
      const [town, state, zip, code] = pickFrom(CITIES_US, words);
      city = `${town}, ${state}`;
      postcode = zip;
      area = code;
    }
    const tel = phone(country, words, area);
    const born = birthday(options.today, minAge, maxAge, words);
    const id = uuidFrom(words);
    const co = country === 'de' ? COMPANY_DE : COMPANY_EN;
    const form = country === 'de' ? pickFrom(COMPANY_DE.form, words) : pickFrom(country === 'uk' ? COMPANY_EN.uk : COMPANY_EN.us, words);
    const company = `${pickFrom(co.first, words)} ${pickFrom(co.trade, words)} ${form}`;
    out.push({
      id: i + 1,
      first_name: first,
      last_name: last,
      email: `${local}@${domain}`,
      phone: tel,
      street,
      house_number: house,
      postcode,
      city,
      birthday: born,
      username: login,
      uuid: id,
      company,
      iban: testIban(words),
    });
  }
  return out;
}

// ── Out ────────────────────────────────────────────────────────────────────────────────

export function toCsv(rows: Person[], fields: Field[], sep: Separator): string {
  return writeCsv([fields as unknown as string[], ...rows.map((r) => fields.map((f) => String(r[f])))], sep, '\n');
}

export function toJson(rows: Person[], fields: Field[]): string {
  return `${JSON.stringify(
    rows.map((r) => Object.fromEntries(fields.map((f) => [f, r[f]]))),
    null,
    2,
  )}\n`;
}

/** A table name every database takes without quotes: letters, digits and _. */
export function tableName(typed: string): string {
  const t = typed.split(/[\s_-]+/).map(ascii).filter(Boolean).join('_');
  return /^[a-z_]/.test(t) ? t : t ? `t_${t}` : 'people';
}

const sqlText = (s: string) => `'${s.replace(/'/g, "''")}'`;

/** One INSERT per row; names unquoted (they're plain), texts in single quotes with '' inside. */
export function toSql(rows: Person[], fields: Field[], table: string): string {
  const cols = fields.join(', ');
  return rows.map((r) => `INSERT INTO ${table} (${cols}) VALUES (${fields.map((f) => (f === 'id' ? String(r.id) : sqlText(r[f]))).join(', ')});\n`).join('');
}

/** How many rows were asked for, kept from 1 to 10,000. */
export function clampCount(n: number): { n: number; clamped: boolean } {
  if (!Number.isFinite(n)) return { n: 1, clamped: true };
  const whole = Math.round(n);
  const kept = Math.min(MAX_ROWS, Math.max(1, whole));
  return { n: kept, clamped: kept !== n };
}
