// The logic of Clean before a chatbot: find what gives a person away in a text (names, e-mail
// addresses, phone numbers, IBANs, card numbers, postal addresses, the German tax ID, IP addresses,
// and links and dates when asked), swap each for a numbered placeholder, and put the real values
// back into the chatbot's answer. Plain TypeScript with erasable types, tested in node; nothing here
// keeps anything: the mapping lives in the component's memory only.
//
// Every finding is a span of the text. Where two overlap (an e-mail inside a link), the longer one
// wins, then the one earlier in KINDS. The same value is always the same placeholder, and the parts
// of a name found whole ("Anna", "Frau Müller" beside "Anna Müller") share its placeholder, so the
// chatbot can tell who is who; Put back writes the whole name for them.

import { FIRST_NAMES, AMBIGUOUS, NOT_SURNAMES, PARTICLES, SECOND_PARTICLES } from './names.ts';

export type Kind = 'iban' | 'card' | 'email' | 'url' | 'ip' | 'taxid' | 'phone' | 'address' | 'date' | 'person' | 'term';
export type Switch = Exclude<Kind, 'term'>;
export type Switches = Record<Switch, boolean>;

/** Which wins when two findings of the same length overlap: the earlier. */
export const KINDS: Kind[] = ['iban', 'card', 'email', 'url', 'ip', 'taxid', 'phone', 'address', 'date', 'person', 'term'];

/** The word in a placeholder, English in both languages, so every chatbot reads them alike. */
export const LABEL: Record<Kind, string> = {
  person: 'PERSON',
  email: 'E-MAIL',
  phone: 'PHONE',
  address: 'ADDRESS',
  iban: 'IBAN',
  card: 'CARD',
  taxid: 'TAX ID',
  ip: 'IP',
  url: 'URL',
  date: 'DATE',
  term: 'TERM',
};

/** Links and dates are often what a question is about, so they stay unless switched on. */
export const DEFAULT_SWITCHES: Switches = { person: true, email: true, phone: true, address: true, iban: true, card: true, taxid: true, ip: true, url: false, date: false };

/** A span to hide. `value` is what's hidden (for "Frau Müller", "Müller"). */
export interface Hit {
  start: number;
  end: number;
  kind: Kind;
  value: string;
  /** A person's name: its words, first to last. */
  parts?: string[];
}

// ── Checks ───────────────────────────────────────────────────────────────────────────────────

/** An IBAN's own check: the country and digits moved to the end, read as a number, mod 97 is 1. */
export function ibanOk(raw: string): boolean {
  const s = raw.replace(/\s+/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s)) return false;
  const moved = s.slice(4) + s.slice(0, 4);
  let rest = 0;
  for (const ch of moved) {
    const v = ch >= 'A' ? ch.charCodeAt(0) - 55 : Number(ch);
    rest = v > 9 ? (rest * 100 + v) % 97 : (rest * 10 + v) % 97;
  }
  return rest === 1;
}

/** The Luhn check card numbers carry in their last digit. */
export function luhn(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

/**
 * The German tax ID (Steuer-Identifikationsnummer): 11 digits, never starting with 0; in the first
 * ten one digit comes twice or three times (three never all in a row) and the rest at most once;
 * the last is a check digit by ISO 7064, MOD 11,10.
 */
export function taxIdOk(raw: string): boolean {
  const s = raw.replace(/\s+/g, '');
  if (!/^[1-9]\d{10}$/.test(s)) return false;
  const counts = new Map<string, number>();
  for (const ch of s.slice(0, 10)) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  const many = [...counts.entries()].filter(([, n]) => n > 1);
  if (many.length !== 1 || many[0][1] > 3) return false;
  if (many[0][1] === 3 && s.slice(0, 10).includes(many[0][0].repeat(3))) return false;
  let product = 10;
  for (let i = 0; i < 10; i++) {
    let sum = (Number(s[i]) + product) % 10;
    if (sum === 0) sum = 10;
    product = (sum * 2) % 11;
  }
  const check = (11 - product) % 10;
  return check === Number(s[10]);
}

// ── Detectors ────────────────────────────────────────────────────────────────────────────────

const L = String.raw`[\p{L}\p{M}]`;
const CAP = String.raw`\p{Lu}`;

function all(re: RegExp, text: string, kind: Kind, ok: (m: RegExpExecArray) => boolean | [number, number] = () => true): Hit[] {
  const out: Hit[] = [];
  for (const m of text.matchAll(re)) {
    const r = ok(m as RegExpExecArray);
    if (!r) continue;
    const start = Array.isArray(r) ? r[0] : m.index!;
    const end = Array.isArray(r) ? r[1] : m.index! + m[0].length;
    out.push({ start, end, kind, value: text.slice(start, end) });
  }
  return out;
}

const EMAIL = new RegExp(String.raw`(?<![\p{L}\p{N}._%+-])[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.\p{L}{2,}(?![\p{L}\p{N}-])`, 'gu');

/** The longest run from an IBAN-looking start that passes its check. */
function ibans(text: string): Hit[] {
  const out: Hit[] = [];
  for (const m of text.matchAll(/(?<![A-Za-z0-9])[A-Z]{2}\d{2}(?: ?[A-Z0-9]){11,32}/g)) {
    const s = m[0];
    // Try the longest first: "DE89 … 00 BIC" reads on into the next word.
    const ends: number[] = [];
    for (let i = 0; i < s.length; i++) if (s[i] !== ' ') ends.push(i + 1);
    for (let k = ends.length; k >= 15; k--) {
      const part = s.slice(0, ends[k - 1]);
      const next = text[m.index! + part.length];
      if (next && /[A-Za-z0-9]/.test(next)) continue;
      if (ibanOk(part)) {
        out.push({ start: m.index!, end: m.index! + part.length, kind: 'iban', value: part });
        break;
      }
    }
  }
  return out;
}

const CARD = /(?<![\d-])(?:\d[ -]?){12,18}\d(?![\d-])/g;
function cardOk(s: string): boolean {
  const digits = s.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19 || !/^[2-6]/.test(digits) || !luhn(digits)) return false;
  if (!/[ -]/.test(s)) return true;
  // Written in its groups: fours (Visa, Mastercard), or 4-6-5 and 4-6-4 (Amex, Diners).
  const groups = s.split(/[ -]/).map((g) => g.length);
  if (groups.slice(0, -1).every((n) => n === 4) && groups[groups.length - 1] <= 4) return true;
  return groups.length === 3 && groups[0] === 4 && groups[1] === 6 && (groups[2] === 5 || groups[2] === 4);
}

const TAXID = /(?<![\d.,])[1-9]\d(?: ?\d){9}(?![\d.,]\d|\d)/g;

const IPV4 = /(?<![\d.])(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?!\d|\.\d)/g;
const IPV6_FULL = /(?<![\w:])(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}(?![\w:])/gi;
const IPV6_SHORT = /(?<![\w:])(?:[0-9a-f]{1,4}(?::[0-9a-f]{1,4})*)?::(?:[0-9a-f]{1,4}(?::[0-9a-f]{1,4})*)?(?![\w:])/gi;
function ipv6Ok(s: string): boolean {
  const groups = s.split(':').filter(Boolean);
  if (groups.length > 7 || groups.length < 2) return false;
  return groups.length >= 3 || groups.some((g) => g.length === 4);
}

const URL_RE = /(?<![\w@])(?:https?:\/\/|www\.)[^\s<>"'`]+/gi;
/** A link's end: no full stop or closing bracket it didn't open. */
function urlEnd(s: string): number {
  let end = s.length;
  while (end > 0) {
    const ch = s[end - 1];
    if (/[.,;:!?'"]/.test(ch)) end--;
    else if (/[)\]}]/.test(ch)) {
      const open = { ')': '(', ']': '[', '}': '{' }[ch]!;
      const part = s.slice(0, end);
      if (part.split(open).length - 1 < part.split(ch).length - 1) end--;
      else break;
    } else break;
  }
  return end;
}

// Phone numbers: international (+49, 0049), national with the leading 0 (030 …, 0171 …, (030) …),
// and the North American 555-123-4567. Groups need a separator between them, so a long run of
// digits can't be split two ways.
const PHONE_INTL = /(?<![\w+./-])(?:\+|00)\d+(?:[ \t]?\(0\)[ \t./-]{0,2}\d+)?(?:[ \t./-]{1,2}\(?\d+\)?)*/g;
const PHONE_NATIONAL = /(?<![\w+.,/-])(?:\(0\d+\)|0\d+)(?:[ \t./-]{1,2}\(?\d+\)?)*/g;
const PHONE_US = /(?<![\w+.-])(?:\(\d{3}\)[ \t]?|\d{3}[-. ])\d{3}[-. ]\d{4}(?![\w-])/g;
function phoneOk(s: string, intl: boolean): boolean {
  const digits = s.replace(/\(0\)/, '').replace(/\D/g, '');
  if (digits.length < (intl ? 9 : 7) || digits.length > 15) return false;
  if (/^\d{1,2}\.\d{1,2}\.\d{2,4}$/.test(s) || /^\d{4}-\d{2}-\d{2}$/.test(s) || /^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(s)) return false;
  // A decimal ("0.1234567") or a version isn't a phone number.
  if (/^0[.,]\d+$/.test(s)) return false;
  return true;
}

// Postal addresses: a German street and number, alone or with its postcode and town; a postcode
// and town at the start of a line, after a comma or after "in"; an English or American street
// address with its town, state and ZIP or British postcode.
const NUM = String.raw`\d{1,4}(?:[ \t]?[a-zA-Z](?!\p{L}))?(?:[ \t]?[-–/][ \t]?\d{1,4}(?:[ \t]?[a-zA-Z](?!\p{L}))?)?(?![\d.,]\d)`;
const SUFFIX = 'straße|strasse|str\\.|weg|gasse|allee|platz|ring|damm|ufer|chaussee|steig|stieg|pfad|markt|wall|graben|promenade|kamp|anger|zeile';
const STREET_DE = String.raw`(?:${CAP}[\p{L}\p{M}-]*?(?:${SUFFIX})|(?:${CAP}[\p{L}\p{M}-]+[ \t]){1,2}(?:Straße|Strasse|Str\.|Weg|Gasse|Allee|Platz|Ring|Damm|Ufer|Chaussee))`;
const STREET_PREFIX = String.raw`(?:Am|An der|An den|Auf dem|Auf der|Im|In der|In den|Zum|Zur|Unter den|Hinter dem|Vor dem|Beim|Bei der)[ \t]+${CAP}[\p{L}\p{M}-]+(?:[ \t]+${CAP}[\p{L}\p{M}-]+)?`;
const TOWN = String.raw`(?:(?:Bad|Sankt|St\.)[ \t]+)?${CAP}[\p{L}\p{M}-]*(?:[ \t]+(?:a\.[ \t]?d\.|am|an[ \t]der|im|in[ \t]der|bei|ob[ \t]der|vor[ \t]der)[ \t]+${CAP}[\p{L}\p{M}-]*|[ \t]*\([\p{L}\p{M} .]+\))?`;
const POSTCODE_TOWN = String.raw`(?:D-|DE-)?\d{5}[ \t]+${TOWN}`;
const BREAK = String.raw`(?:[ \t]*,[ \t]*|[ \t]*\r?\n[ \t]*|[ \t]+)`;
const ADDRESS_DE = new RegExp(String.raw`(?<![\p{L}\p{M}])${STREET_DE}[ \t]+${NUM}(?:${BREAK}${POSTCODE_TOWN})?(?![\p{L}\p{M}])`, 'gu');
const ADDRESS_PREFIX = new RegExp(String.raw`(?<![\p{L}\p{M}])${STREET_PREFIX}[ \t]+${NUM}${BREAK}${POSTCODE_TOWN}(?![\p{L}\p{M}])`, 'gu');
const ADDRESS_TOWN = new RegExp(String.raw`(?:(?<=^[ \t]*)|(?<=[,;][ \t]*)|(?<=\b(?:in|aus|nach)[ \t]+))${POSTCODE_TOWN}(?![\p{L}\p{M}])`, 'gmu');
const EN_SUFFIX = 'Street|St|Avenue|Ave|Road|Rd|Lane|Ln|Drive|Dr|Boulevard|Blvd|Court|Ct|Place|Pl|Way|Square|Sq|Terrace|Close|Crescent|Parkway|Pkwy|Highway|Hwy|Row|Gardens|Mews';
// A town's words have small letters: "DC" and "NW1" are the state and the postcode.
const EN_TOWN = String.raw`${CAP}\p{Ll}[\p{L}\p{M}'.-]*(?:[ \t]+${CAP}\p{Ll}[\p{L}\p{M}'.-]*){0,2}`;
const ADDRESS_EN = new RegExp(
  String.raw`(?<![\w-])\d{1,5}[A-Za-z]?[ \t]+(?:${CAP}[\p{L}\p{M}'.-]*[ \t]+){1,3}(?:${EN_SUFFIX})\b\.?(?:[ \t]+(?:N|S|E|W|NE|NW|SE|SW)\b)?` +
    String.raw`(?:,?[ \t]+(?:Apt|Apartment|Suite|Ste|Unit|Flat)\.?[ \t]*#?\w+|[ \t]*#[ \t]*\w+)?` +
    String.raw`(?:(?:,[ \t]*|[ \t]*\r?\n[ \t]*)${EN_TOWN}){0,2}` +
    String.raw`(?:,?[ \t]+[A-Z]{2}[ \t]+\d{5}(?:-\d{4})?|,?[ \t]+[A-Z]{1,2}\d[A-Z\d]?[ \t]?\d[A-Z]{2})?(?![\p{L}\p{N}])`,
  'gu',
);

// Dates, when switched on: 03.12.1985, 1985-12-03, 12/3/1985, "3. Dezember 1985", "December 3rd, 1985".
const MONTHS = 'Januar|Jänner|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember|January|February|March|May|June|July|October|December|Jan|Feb|Mär|Mrz|Mar|Apr|Jun|Jul|Aug|Sept|Sep|Okt|Oct|Nov|Dez|Dec';
const DATES = [
  /(?<![\d.])\d{1,2}\.[ \t]?\d{1,2}\.[ \t]?(?:\d{4}|\d{2})(?![\d.]\d|\d)/g,
  /(?<![\d-])\d{4}-\d{2}-\d{2}(?![\d-])/g,
  /(?<![\d/])\d{1,2}\/\d{1,2}\/(?:\d{4}|\d{2})(?![\d/])/g,
  new RegExp(String.raw`(?<![\p{L}\p{N}])\d{1,2}\.?[ \t]+(?:${MONTHS})\.?(?:[ \t]+\d{4})?(?![\p{L}\p{N}])`, 'gu'),
  new RegExp(String.raw`(?<![\p{L}\p{N}])(?:${MONTHS})\.?[ \t]+\d{1,2}(?:st|nd|rd|th)?(?:,?[ \t]+\d{4})?(?![\p{L}\p{N}])`, 'gu'),
];

// ── Names ────────────────────────────────────────────────────────────────────────────────────

const TITLES = new Set(['Herr', 'Herrn', 'Frau', 'Hr', 'Fr', 'Dr', 'Prof', 'Mr', 'Mrs', 'Ms', 'Mx', 'Miss', 'Sir', 'Dame']);
/** Titles that are written with a full stop. */
const DOTTED = new Set(['Hr', 'Fr', 'Dr', 'Prof']);
const WORD = /[\p{L}\p{M}]+(?:['’-][\p{L}\p{M}]+)*/gu;

const isFirst = (w: string) => FIRST_NAMES.has(w) || (/^[^-]+-[^-]+$/.test(w) && w.split('-').every((p) => FIRST_NAMES.has(p)));
const isSurname = (w: string) => /^\p{Lu}/u.test(w) && w.length >= 2 && !NOT_SURNAMES.has(w) && !TITLES.has(w) && /\p{Ll}|^\p{Lu}{2,}$/u.test(w);

/** People: a first name and a surname, a title and a name, a first name alone (not an everyday word). */
function people(text: string): Hit[] {
  const words = [...text.matchAll(WORD)].map((m) => ({ w: m[0], start: m.index!, end: m.index! + m[0].length }));
  // Only spaces between two words of a name: no line break, no comma.
  const near = (a: number, b: number) => b < words.length && /^[ \t ]+$/.test(text.slice(words[a].end, words[b].start));
  const out: Hit[] = [];
  for (let i = 0; i < words.length; i++) {
    let k = i;
    let titled = false;
    // Titles: "Frau Dr. Müller", "Mr Smith".
    while (TITLES.has(words[k].w)) {
      const dot = text[words[k].end] === '.';
      if (DOTTED.has(words[k].w) && !dot) break;
      const after = words[k].end + (dot ? 1 : 0);
      if (k + 1 >= words.length || !/^[ \t ]+$/.test(text.slice(after, words[k + 1].start))) break;
      titled = true;
      k++;
    }
    const from = k;
    const parts: string[] = [];
    let last = -1;
    // First names, up to two ("Anna Maria"), then particles ("von der"), then the surname.
    while (k < words.length && parts.length < 2 && isFirst(words[k].w) && (last < 0 || near(last, k))) {
      parts.push(words[k].w);
      last = k++;
    }
    if (!titled && !parts.length) continue;
    const particles: number[] = [];
    if (k < words.length && (last < 0 ? titled : near(last, k)) && PARTICLES.has(words[k].w)) {
      particles.push(k);
      if (k + 1 < words.length && near(k, k + 1) && SECOND_PARTICLES.has(words[k + 1].w)) particles.push(k + 1);
    }
    const s = particles.length ? particles[particles.length - 1] + 1 : k;
    const linked = particles.length ? near(particles[particles.length - 1], s) : last < 0 ? s < words.length : near(last, s);
    let end = last;
    if (s < words.length && linked && isSurname(words[s].w)) {
      for (const p of particles) parts.push(words[p].w);
      parts.push(words[s].w);
      end = s;
    }
    if (end < 0) continue;
    const startAt = words[from].start;
    const endAt = words[end].end;
    if (parts.length === 1 && !titled && AMBIGUOUS.has(parts[0])) {
      i = Math.max(i, end);
      continue;
    }
    out.push({ start: startAt, end: endAt, kind: 'person', value: text.slice(startAt, endAt), parts });
    i = end;
  }
  return out;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The words someone asked to hide too: whole words, any case, any spacing between them. */
function terms(text: string, also: string[]): Hit[] {
  const out: Hit[] = [];
  for (const raw of also) {
    const term = raw.trim();
    if (term.length < 2) continue;
    const re = new RegExp(String.raw`(?<![\p{L}\p{M}\p{N}])${term.split(/\s+/).map(escape).join(String.raw`\s+`)}(?![\p{L}\p{M}\p{N}])`, 'giu');
    out.push(...all(re, text, 'term'));
  }
  return out;
}

/** Parses "Müller, Projekt Falke" (commas, semicolons or lines) into words to hide. */
export const parseAlso = (typed: string) =>
  typed
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);

/** Every finding, overlaps settled: longer first, then by KINDS. Sorted by where it starts. */
export function find(text: string, on: Switches, also: string[] = []): Hit[] {
  const found: Hit[] = [];
  if (on.iban) found.push(...ibans(text));
  if (on.card) found.push(...all(CARD, text, 'card', (m) => cardOk(m[0])));
  if (on.email) found.push(...all(EMAIL, text, 'email'));
  if (on.url) found.push(...all(URL_RE, text, 'url', (m) => [m.index!, m.index! + urlEnd(m[0])]));
  if (on.ip) {
    found.push(...all(IPV4, text, 'ip'));
    found.push(...all(IPV6_FULL, text, 'ip'), ...all(IPV6_SHORT, text, 'ip', (m) => ipv6Ok(m[0])));
  }
  if (on.taxid) found.push(...all(TAXID, text, 'taxid', (m) => taxIdOk(m[0])));
  if (on.phone) {
    found.push(...all(PHONE_INTL, text, 'phone', (m) => phoneOk(m[0], true)));
    found.push(...all(PHONE_NATIONAL, text, 'phone', (m) => phoneOk(m[0], false)));
    found.push(...all(PHONE_US, text, 'phone', (m) => phoneOk(m[0], false)));
  }
  if (on.address) for (const re of [ADDRESS_DE, ADDRESS_PREFIX, ADDRESS_TOWN, ADDRESS_EN]) found.push(...all(re, text, 'address', (m) => m[0].trim().length > 6));
  if (on.date) for (const re of DATES) found.push(...all(re, text, 'date'));
  if (on.person) found.push(...people(text));
  found.push(...terms(text, also));

  // The digits inside something shaped like an IBAN (one with a typo, say) aren't a phone number.
  const shaped = [...text.matchAll(/(?<![A-Za-z0-9])[A-Z]{2}\d{2}(?: ?[A-Z0-9]){11,32}/g)].map((m) => [m.index!, m.index! + m[0].length]);
  const inside = (h: Hit) => (h.kind === 'phone' || h.kind === 'taxid' || h.kind === 'card') && shaped.some(([a, b]) => h.start > a && h.start < b);
  for (let i = found.length - 1; i >= 0; i--) if (inside(found[i])) found.splice(i, 1);

  const rank = (h: Hit) => KINDS.indexOf(h.kind);
  found.sort((a, b) => b.end - b.start - (a.end - a.start) || rank(a) - rank(b) || a.start - b.start);
  const taken = new Uint8Array(text.length + 1);
  const kept: Hit[] = [];
  for (const h of found) {
    if (h.end <= h.start) continue;
    let free = true;
    for (let i = h.start; i < h.end; i++)
      if (taken[i]) {
        free = false;
        break;
      }
    if (!free) continue;
    taken.fill(1, h.start, h.end);
    kept.push(h);
  }
  kept.sort((a, b) => a.start - b.start);
  if (on.person) return link(text, kept, taken);
  return kept;
}

// ── Who is who ───────────────────────────────────────────────────────────────────────────────

/** A person found by their whole name: its words, the longest way it's written. */
interface Person {
  whole: string;
  first: string;
  last: string;
}

const fold = (s: string) => s.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * Ties the parts of a name to the person found whole: "Anna" and "Frau Müller" beside "Anna
 * Müller", the surname or first name on its own elsewhere, and a word someone asked to hide that is
 * one of them. Each part gets `parts` of its person, so they share one placeholder. A part that
 * fits two people stays its own.
 */
function link(text: string, hits: Hit[], taken: Uint8Array): Hit[] {
  const people: Person[] = [];
  for (const h of hits) {
    if (h.kind !== 'person' || !h.parts || h.parts.length < 2) continue;
    const first = h.parts[0];
    const last = h.parts[h.parts.length - 1];
    const same = people.find((p) => p.first === first && p.last === last);
    const whole = h.parts.join(' ');
    if (same) {
      if (whole.length > same.whole.length) same.whole = whole;
    } else people.push({ whole, first, last });
  }
  if (!people.length) return hits;
  const byPart = (w: string) => {
    const f = fold(w);
    const matches = people.filter((p) => fold(p.first) === f || fold(p.last) === f);
    return matches.length === 1 ? matches[0] : null;
  };
  const personOf = (p: Person) => [...p.whole.split(' ')];
  for (const h of hits) {
    if (h.kind === 'person' && h.parts && h.parts.length >= 2) {
      const p = people.find((x) => x.first === h.parts![0] && x.last === h.parts![h.parts!.length - 1]);
      if (p) h.parts = personOf(p);
    } else if ((h.kind === 'person' && h.parts?.length === 1) || h.kind === 'term') {
      const p = byPart(h.value);
      if (p) {
        h.kind = 'person';
        h.parts = personOf(p);
      }
    }
  }
  // A known first name or surname on its own, where nothing else was found.
  const names = [...new Set(people.flatMap((p) => [p.first, p.last]))].filter((w) => w.length >= 3 && byPart(w));
  if (!names.length) return hits;
  const re = new RegExp(String.raw`(?<![\p{L}\p{M}\p{N}'’-])(?:${names.map(escape).join('|')})(?![\p{L}\p{M}\p{N}'’-])`, 'gu');
  const more: Hit[] = [];
  for (const m of text.matchAll(re)) {
    const start = m.index!;
    const end = start + m[0].length;
    let free = true;
    for (let i = start; i < end; i++)
      if (taken[i]) {
        free = false;
        break;
      }
    if (!free) continue;
    more.push({ start, end, kind: 'person', value: m[0], parts: personOf(byPart(m[0])!) });
  }
  return [...hits, ...more].sort((a, b) => a.start - b.start);
}

// ── Placeholders ─────────────────────────────────────────────────────────────────────────────

/** One thing hidden, however often and however it's written. */
export interface Entity {
  /** Kind and the value, folded: what makes two findings the same. */
  key: string;
  kind: Kind;
  n: number;
  /** "[PERSON 1]" */
  placeholder: string;
  /** What Put back writes: the whole name for a person, else the first way it was written. */
  value: string;
  /** Every way it's written in the text. */
  forms: string[];
  count: number;
}

/** A piece of the clean text: as it was, or a placeholder. */
export interface Piece {
  text: string;
  /** The entity's key, for a placeholder. */
  key?: string;
}

export interface Scrubbed {
  text: string;
  pieces: Piece[];
  /** In the order they first come, numbered by kind. */
  entities: Entity[];
  /** "PERSON 1" → "Anna Müller", for Put back: only what was hidden. */
  map: Map<string, string>;
}

/** A value as it's compared: a phone number by its digits (030 … and +49 30 … are one), an IBAN without spaces. */
export function keyOf(kind: Kind, value: string, parts?: string[]): string {
  let v = value;
  if (kind === 'person') v = fold((parts ?? [value]).join(' '));
  else if (kind === 'phone') {
    v = value.replace(/\(0\)/, '').replace(/[^\d+]/g, '').replace(/^00/, '+');
    if (/^0/.test(v)) v = `+49${v.slice(1)}`;
  } else if (kind === 'iban' || kind === 'card' || kind === 'taxid') v = value.replace(/[\s-]/g, '').toUpperCase();
  else v = fold(value);
  return `${kind}:${v}`;
}

export const placeholderOf = (kind: Kind, n: number) => `[${LABEL[kind]} ${n}]`;

/**
 * The text with each finding swapped for its placeholder, except the ones in `keep` (entity keys
 * someone switched back on). Numbers don't move when something is kept.
 */
export function scrub(text: string, on: Switches, also: string[] = [], keep: ReadonlySet<string> = new Set()): Scrubbed {
  const hits = find(text, on, also);
  const byKey = new Map<string, Entity>();
  const counts = new Map<Kind, number>();
  const entities: Entity[] = [];
  const keyed = hits.map((h) => {
    const key = keyOf(h.kind, h.value, h.parts);
    let e = byKey.get(key);
    if (!e) {
      const n = (counts.get(h.kind) ?? 0) + 1;
      counts.set(h.kind, n);
      // An address over several lines goes back on one: it lands in a sentence.
      const value = h.kind === 'person' && h.parts ? h.parts.join(' ') : h.value.replace(/[ \t]*\r?\n[ \t]*/g, ', ');
      e = { key, kind: h.kind, n, placeholder: placeholderOf(h.kind, n), value, forms: [], count: 0 };
      byKey.set(key, e);
      entities.push(e);
    }
    e.count++;
    const form = h.value.replace(/\s*\r?\n\s*/g, ', ');
    if (!e.forms.includes(form)) e.forms.push(form);
    return { h, e };
  });
  const pieces: Piece[] = [];
  let at = 0;
  for (const { h, e } of keyed) {
    if (keep.has(e.key)) continue;
    if (h.start > at) pieces.push({ text: text.slice(at, h.start) });
    pieces.push({ text: e.placeholder, key: e.key });
    at = h.end;
  }
  if (at < text.length) pieces.push({ text: text.slice(at) });
  const map = new Map<string, string>();
  for (const e of entities) if (!keep.has(e.key)) map.set(`${LABEL[e.kind]} ${e.n}`, e.value);
  return { text: pieces.map((p) => p.text).join(''), pieces, entities, map };
}

// ── Put back ─────────────────────────────────────────────────────────────────────────────────

const LABEL_RE = 'PERSON|E[ _-]?MAIL|PHONE|ADDRESS|IBAN|CARD|TAX[ _-]?ID|IP|URL|DATE|TERM';
const PUT_BACK = new RegExp(String.raw`(?:(\\?\[|<|\{|\()([ \t]*))?(${LABEL_RE})[ _-]?(\d+)(?![\d\p{L}])(?:([ \t]*)(\\?\]|>|\}|\)))?`, 'giu');
/** A label as a chatbot writes it outside brackets: "PERSON", "Person", "E-Mail", "Tax ID". */
const BARE = /^[A-Z][A-Za-z]*(?:[ _-][A-Z][A-Za-z]*)*$/;

/** "e-mail" → "E-MAIL", "tax_id" → "TAX ID": the label as LABEL writes it. */
function labelOf(typed: string): string {
  const u = typed.toUpperCase().replace(/[ _-]/g, '');
  return u === 'EMAIL' ? 'E-MAIL' : u === 'TAXID' ? 'TAX ID' : u;
}

export interface PutBack {
  text: string;
  /** The answer in pieces, the values put back marked. */
  pieces: { text: string; back?: boolean }[];
  /** How many placeholders became their values again. */
  count: number;
  /** Placeholders in the answer that aren't ours (the chatbot made one up), each once. */
  unknown: string[];
}

/**
 * The chatbot's answer with the real values back: "[PERSON 1]", "[person 1]", "PERSON 1",
 * "**[PERSON 1]**" (the bold stays), "\[PERSON 1\]" from Markdown, "<PERSON_1>". Bare ones only in
 * capitals or as a name ("Person 1"), so "person 1" in a sentence stays.
 */
export function putBack(answer: string, map: ReadonlyMap<string, string>): PutBack {
  let count = 0;
  const unknown: string[] = [];
  const pieces: { text: string; back?: boolean }[] = [];
  let at = 0;
  type Args = [string, string | undefined, string | undefined, string, string, string | undefined, string | undefined, number];
  const text = answer.replace(PUT_BACK, (...args) => {
    const [whole, open, s1, label, n, s2, close, offset] = args as unknown as Args;
    const bracketed = open !== undefined && close !== undefined;
    if (!bracketed) {
      // A bare label needs its capitals and a word of its own: "UPDATE 1" holds no DATE.
      if (!BARE.test(label)) return whole;
      if (open === undefined && /[\p{L}\p{N}]/u.test(answer[offset - 1] ?? '')) return whole;
    }
    const key = `${labelOf(label)} ${Number(n)}`;
    const value = map.get(key);
    if (value === undefined) {
      if (bracketed || /^[A-Z][A-Z _-]*$/.test(label)) {
        const shown = `[${key}]`;
        if (!unknown.includes(shown)) unknown.push(shown);
      }
      return whole;
    }
    count++;
    // A bracket on one side only belongs to the sentence around it: it stays.
    const before = bracketed ? '' : `${open ?? ''}${s1 ?? ''}`;
    const after = bracketed ? '' : `${s2 ?? ''}${close ?? ''}`;
    if (offset > at) pieces.push({ text: answer.slice(at, offset) });
    if (before) pieces.push({ text: before });
    pieces.push({ text: value, back: true });
    if (after) pieces.push({ text: after });
    at = offset + whole.length;
    return before + value + after;
  });
  if (at < answer.length) pieces.push({ text: answer.slice(at) });
  return { text, pieces, count, unknown };
}
