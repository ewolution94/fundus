// What Clean up text does, step by step. Plain TypeScript with erasable types, tested in node.
//
// The steps run in one fixed order, whichever are switched on, so the result never depends on the
// order they were ticked in:
//   1. plain quotes and dashes   (before anything compares or sorts characters)
//   2. trim lines                (spaces at a line's start and end)
//   3. collapse double spaces    (runs between words; indentation is trim's)
//   4. remove clutter            (a photo's stray marks; before joining, which would hide the lines)
//   5. join stray line breaks    (wrapped lines into paragraphs; blank lines stay)
//   6. remove empty lines        (after joining, or every paragraph would run into one)
//   7. case
//   8. remove duplicate lines    (after case, so "Apple" and "APPLE" are one when lowered)
//   9. sort lines
// Line breaks come out as \n whatever came in. A line break at the very end stays as it was.

import { unixLines } from '../../lib/textfile.ts';
import { parseNumber } from '../../lib/numbers.ts';

export type CaseMode = 'keep' | 'upper' | 'lower' | 'title' | 'sentence';
export type SortMode = 'off' | 'az' | 'za' | 'num';

export interface Steps {
  quotes: boolean;
  trim: boolean;
  spaces: boolean;
  clutter: boolean;
  join: boolean;
  empty: boolean;
  case: CaseMode;
  dupes: boolean;
  sort: SortMode;
}

export interface Changes {
  quotes: number;
  trimmed: number;
  spaces: number;
  /** Lines of clutter that went. */
  clutter: number;
  /** Stray symbols that went from the lines that stayed. */
  stray: number;
  joined: number;
  empty: number;
  /** Words whose case changed. */
  cased: number;
  dupes: number;
  /** Lines that moved. */
  sorted: number;
}

export const NONE: Steps = { quotes: false, trim: false, spaces: false, clutter: false, join: false, empty: false, case: 'keep', dupes: false, sort: 'off' };

interface Step {
  text: string;
  n: number;
}

/** The text without its final line break, and whether it had one: line steps work on the body. */
function body(text: string): { lines: string[]; end: string } {
  const end = text.endsWith('\n') ? '\n' : '';
  return { lines: (end ? text.slice(0, -1) : text).split('\n'), end };
}

const blank = (line: string) => !/\S/.test(line);

// 1. “Curly” quotes, ‘apostrophes’, dashes and the ellipsis as a keyboard types them.
const PLAIN: Record<string, string> = {
  '“': '"', '”': '"', '„': '"', '‟': '"', '″': '"',
  '‘': "'", '’': "'", '‚': "'", '‛': "'", '′': "'",
  '–': '-', '‒': '-', '―': '-', '−': '-', '‐': '-', '‑': '-',
  '—': '--',
  '…': '...',
};
const CURLY = new RegExp(`[${Object.keys(PLAIN).join('')}]`, 'g');

export function plainQuotes(text: string): Step {
  let n = 0;
  const out = text.replace(CURLY, (ch) => {
    n++;
    return PLAIN[ch];
  });
  return { text: out, n };
}

// 2. Spaces and tabs at the start and end of each line (no-break and ideographic spaces too).
const EDGE = /^[ \t  -   　]+|[ \t  -   　]+$/g;

export function trimLines(text: string): Step {
  const { lines, end } = body(text);
  let n = 0;
  const out = lines.map((line) => {
    const t = line.replace(EDGE, '');
    if (t !== line) n++;
    return t;
  });
  return { text: out.join('\n') + end, n };
}

// 3. Two or more spaces (or tabs) between two words become one.
const RUN = /(?<=\S)[ \t  -   　]{2,}(?=\S)/g;

export function collapseSpaces(text: string): Step {
  let n = 0;
  const out = text.replace(RUN, () => {
    n++;
    return ' ';
  });
  return { text: out, n };
}

// 4. Clutter: what a photo's text picks up besides its words (a frame, a logo, a drawing read as
// letters: "° eo Ld Ld", "[J", "— © © ) © © |"). A line goes when it holds no real word. In a line
// that stays, a symbol standing alone goes ("°®", a lone ".") unless it belongs: a dash, &, : or /
// between words, a unit after a number ("50 %"), a currency before one, "!" or "?" after a word, a
// list's or a heading's marker. No dictionary: a real word is three letters or more that could be one
// (a vowel, capitals where words have them), or one of the short words of German and English (du,
// wo, in, a, I); numbers, dates, prices, links and emoji are real too. Code is left as it is, and so
// is a fenced block in Markdown.

/** Words of one or two letters, German and English (and the few abbreviations written like them). */
const SHORT = new Set(
  'a i ab am an da du eh ei er es im in ja je na ob oh so um wo zu ah as at be by do go he hi if is it me my no of ok on or ox to uh up us we ye yo eu tv pc uk id'.split(' '),
);
/** Units written after a number, in letters ("2 kg", "5 km"). */
const UNITS = new Set('m cm mm km g kg mg t l ml cl dl h min s ms qm kb mb gb tb kw kwh ps hz khz mhz ghz px pt st stk x ct eur usd chf gbp kcal mph'.split(' '));

/** A pictograph or an emoji, but not the ©, ® and ™ a logo leaves behind. */
const isEmoji = (token: string) =>
  /\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F|\u20E3/u.test(token) || [...token].some((ch) => /\p{Extended_Pictographic}/u.test(ch) && !'©®™‼⁉'.includes(ch));

/** :-) ;) :D <3 ^^ xD */
const EMOTICON = /^(?:[:;=][-'^o]?[)(\][DPpOo3|/\\*]+[.,!?]*|<3+|\^[_.-]?\^|[xX]D+)$/u;

/** Capitals where words have them: word, Word, WORD, PDFs, iPhone, McDonald. */
const CASED = /^(?:\p{Lu}?\p{Ll}+|\p{Lu}+s?|\p{Ll}+\p{Lu}\p{Ll}+|\p{Lu}\p{Ll}+\p{Lu}\p{Ll}+)$/u;

/** Could these letters be a word of three or more? */
function plausible(part: string): boolean {
  if ([...part].length < 3 || /^(\p{L})\1+$/iu.test(part)) return false;
  if (!/\p{Script=Latin}/u.test(part)) return true; // Greek, Cyrillic, CJK …: no vowels to look for here
  if (!CASED.test(part)) return false;
  const bare = part.normalize('NFD').replace(/\p{M}/gu, '');
  // A vowel, or an acronym (PDF, HTML).
  return /[aeiouyæøœ]/i.test(bare) || /^\p{Lu}{3,6}s?$/u.test(part);
}

const short = (part: string) => SHORT.has(part.toLowerCase()) && CASED.test(part) && part !== 'i';

type Kind = 'strong' | 'weak' | 'stray' | 'symbol';

/**
 * What a token is: `strong`, a word on its own (a word, a date or a price, a link, an emoji); `weak`,
 * real but too little alone (du, a, 12, z.B., A4); `stray`, letters that aren't a word ("eo", "[J");
 * `symbol`, no letter, digit or emoji at all.
 */
function kindOf(token: string): Kind {
  if (isEmoji(token) || EMOTICON.test(token)) return 'strong';
  const core = token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  if (!core) return 'symbol';
  if (/^(?:https?:\/\/|www\.)|^[\w.+-]+@[\w-]+\.\w/iu.test(core)) return 'strong';
  const letters = (core.match(/\p{L}/gu) ?? []).length;
  const digits = (core.match(/\p{N}/gu) ?? []).length;
  if (!letters) return digits >= 3 || /\p{N}[.,:/]\p{N}/u.test(core) || /[€$£¥%‰]/u.test(token) ? 'strong' : 'weak';
  if (digits) return core.length >= 3 ? 'strong' : 'weak';
  if (/^\p{L}{1,3}(?:\.\p{L}{1,3})+$/u.test(core)) return 'weak';
  const parts = core.replace(/['’](?:s|t|d|m|re|ve|ll)$/iu, '').split(/[^\p{L}]+/u).filter(Boolean);
  // Wi-Fi, T-Shirt: the halves may be short, the whole is a word.
  if (parts.some(plausible) || (parts.length > 1 && plausible(parts.join('')))) return 'strong';
  if (parts.every(short)) return 'weak';
  // An abbreviation: Nr., Dr., bzw.
  if (parts.length === 1 && core.length <= 4 && token.endsWith('.')) return 'weak';
  return 'stray';
}

/** Symbols that join two words: a dash, &, +, /, |, :, =, an arrow, an ellipsis. */
const JOINER = /^(?:[-–—―‒‐−]{1,3}|&|\+|\/|\||·|•|:|=|×|≈|~|<|>|→|←|↔|⇒|->|=>|\.{2,3}|…)$/u;
const UNIT_SIGN = /^(?:%|‰|°|€|\$|£|¥|¢|′|″)[.,;:!?]*$/u;
const CURRENCY = /^[€$£¥]$/u;
/** A list's item, a heading or a quote at the line's start: kept as it is. */
const MARKER = /^(?:[-*•·▪◦–—+>→✓✔☐☑]|#{1,6}|\d{1,3}[.)]|[a-z][.)]|\[[ xX]?\])\s+/iu;
const FENCE = /^\s*(?:```|~~~)/;

/** Lines that read as code: a statement's end, a comment, an operator, a call, a tag. */
const CODE = [
  /[;{}]\s*$/,
  /^\s*[{}()[\]]+[;,]?\s*$/,
  /^\s*(?:\/\/|\/\*|\*\/|#!|#include|<\?php|<!--)/,
  /=>|===?|!==?|&&|\|\||::|\+\+|\+=|-=/,
  /^\s*(?:import|export|const|let|var|function|def|class|return|public|private|static|package|using|fn|func)\s/,
  /\b[A-Za-z_$][\w$]*\([^()]*\)/,
  /<\/?[a-z][\w-]*(?:\s[^>]*)?>/i,
];

export function looksLikeCode(lines: string[]): boolean {
  const filled = lines.filter((l) => !blank(l));
  const code = filled.filter((l) => CODE.some((re) => re.test(l))).length;
  return code >= 2 && code >= filled.length * 0.3;
}

/** One line: null when it's clutter, else the line without its stray symbols and how many went. */
function clutterOf(line: string): { line: string | null; marks: number } {
  const [, indent, content, trail] = line.match(/^(\s*)(.*?)(\s*)$/su) as RegExpMatchArray;
  const marker = content.match(MARKER)?.[0] ?? '';
  const rest = content.slice(marker.length);
  const bits = rest.split(/(\s+)/);
  const tokens = bits.filter((_, i) => i % 2 === 0);
  const kinds = tokens.map(kindOf);
  const isNumber = (i: number) => i >= 0 && i < tokens.length && kinds[i] !== 'symbol' && !/\p{L}/u.test(tokens[i]) && /\p{N}/u.test(tokens[i]);
  // "2 kg", "5 km", "20 °C": a unit after a number is part of it.
  kinds.forEach((k, i) => {
    if (k === 'stray' && isNumber(i - 1) && (/^°[CFK]$/u.test(tokens[i].replace(/[.,;:!?]+$/u, '')) || UNITS.has(tokens[i].replace(/[^\p{L}]/gu, '').toLowerCase()))) kinds[i] = 'weak';
  });
  // Symbols that belong to the word or number beside them: "15 €", "€ 15", "© 2026 OTTO".
  const bound = tokens.map(
    (t, i) => kinds[i] === 'symbol' && ((UNIT_SIGN.test(t) && isNumber(i - 1)) || (CURRENCY.test(t) && isNumber(i + 1)) || (t === '©' && (isNumber(i + 1) || kinds[i + 1] === 'strong'))),
  );
  const near = (i: number) => i >= 0 && i < tokens.length && (kinds[i] !== 'symbol' || bound[i]);
  // "--- name ---", "*** Ende ***": the same symbols around a title frame it.
  const framed = tokens.length >= 3 && kinds[0] === 'symbol' && tokens[0] === tokens[tokens.length - 1] && kinds.some((k) => k === 'strong');
  const keep = tokens.map((t, i) => {
    if (kinds[i] !== 'symbol' || bound[i]) return true;
    if (framed && (i === 0 || i === tokens.length - 1)) return true;
    if (JOINER.test(t) && near(i - 1) && near(i + 1)) return true;
    // French spacing ("Bonjour !"), a colon after a label ("Datum :").
    return /^[!?:;]+$/.test(t) && near(i - 1) && !/[.!?:;,]$/.test(tokens[i - 1]);
  });
  let strong = 0;
  let weak = 0;
  let stray = 0;
  let junk = 0;
  kinds.forEach((k, i) => {
    if (k === 'strong') strong++;
    else if (k === 'weak') weak++;
    else if (k === 'stray') stray++;
    else if (!keep[i]) junk++;
  });
  const real = strong + weak;
  const stays = strong ? real >= stray + junk : !stray && real > 0 && real > junk;
  if (!stays) return { line: null, marks: 0 };
  if (!junk) return { line, marks: 0 };
  // The stray symbols go with the space before them (after them, at the start).
  const out: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    if (!keep[i]) continue;
    if (out.length) out.push(bits[2 * i - 1]);
    out.push(tokens[i]);
  }
  return { line: indent + marker + out.join('') + trail, marks: junk };
}

export function removeClutter(text: string): Step & { lines: number; marks: number } {
  const { lines, end } = body(text);
  if (looksLikeCode(lines)) return { text, n: 0, lines: 0, marks: 0 };
  const out: string[] = [];
  let dropped = 0;
  let marks = 0;
  let fenced = false;
  for (const line of lines) {
    if (FENCE.test(line)) fenced = !fenced;
    if (fenced || FENCE.test(line) || blank(line)) {
      out.push(line);
      continue;
    }
    const r = clutterOf(line);
    if (r.line === null) dropped++;
    else {
      out.push(r.line);
      marks += r.marks;
    }
  }
  return { text: out.join('\n') + (out.length ? end : ''), n: dropped + marks, lines: dropped, marks };
}

// 5. Lines broken inside a paragraph (a PDF's or an email's wrapping) join into one; a blank line
// still separates paragraphs, and a list item keeps its own line.
const ITEM = /^\s*(?:[-*•·▪◦–—]|\d{1,3}[.)]|[a-z][.)])\s/i;
/** After "Ein-": the hyphen stands for the word's other half ("Ein- und Ausgang", "pre- and post-"). */
const SUSPENDED = /^(?:und|oder|bis|sowie|bzw\.?|and|or|nor|to)\s/u;

export function joinLines(text: string): Step {
  const { lines, end } = body(text);
  const out: string[] = [];
  let n = 0;
  for (const line of lines) {
    const prev = out.length ? out[out.length - 1] : null;
    if (prev !== null && !blank(prev) && !blank(line) && !ITEM.test(line)) {
      let left = prev.replace(/\s+$/, '');
      const right = line.replace(/^\s+/, '');
      let glue = ' ';
      // A word broken with a hyphen at the line's end: "Gemein-\nschaft" is one word again, and
      // "Weihnachts-\nWichteln" keeps its hyphen; "Ein-\nund Ausgang" keeps it with the space.
      if (/\p{L}-$/u.test(left) && !SUSPENDED.test(right)) {
        glue = '';
        if (/^\p{Ll}/u.test(right)) left = left.slice(0, -1);
      }
      out[out.length - 1] = left + glue + right;
      n++;
    } else out.push(line);
  }
  return { text: out.join('\n') + end, n };
}

// 6. Lines with nothing (or only spaces) on them.
export function removeEmpty(text: string): Step {
  const { lines, end } = body(text);
  const out = lines.filter((line) => !blank(line));
  // A text of nothing but blank lines ends up empty, without its final break.
  return { text: out.join('\n') + (out.length ? end : ''), n: lines.length - out.length };
}

// 7. Case. Title Case capitalises every word (after a hyphen too, not after an apostrophe), Sentence
// case the first letter of the text, of each sentence and of each paragraph.
const WORD_START = /(^|[^\p{L}\p{M}\p{N}'’])(\p{L})/gu;
const SENTENCE_START = /(^\s*|[.!?…]["'”’»)\]]*\s+|\n\s*\n\s*)(\p{L})/gu;

export function setCase(text: string, mode: CaseMode, locale = 'en'): Step {
  if (mode === 'keep') return { text, n: 0 };
  const lower = text.toLocaleLowerCase(locale);
  let out: string;
  if (mode === 'upper') out = text.toLocaleUpperCase(locale);
  else if (mode === 'lower') out = lower;
  else if (mode === 'title') out = lower.replace(WORD_START, (_, before: string, letter: string) => before + letter.toLocaleUpperCase(locale));
  else out = lower.replace(SENTENCE_START, (_, before: string, letter: string) => before + letter.toLocaleUpperCase(locale));
  // Case never moves spaces, so the words line up one to one.
  const a = text.split(/\s+/);
  const b = out.split(/\s+/);
  let n = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++;
  return { text: out, n };
}

// 8. The second and later copies of a line go; blank lines (paragraph breaks) are never duplicates.
export function removeDuplicates(text: string): Step {
  const { lines, end } = body(text);
  const seen = new Set<string>();
  const out = lines.filter((line) => {
    if (blank(line)) return true;
    if (seen.has(line)) return false;
    seen.add(line);
    return true;
  });
  return { text: out.join('\n') + end, n: lines.length - out.length };
}

// 9. Sorting: A–Z and Z–A the way the language sorts (ä with a, "Item 2" before "Item 10");
// by number reads the first number on each line ("12,50 €", "-3", "1.500"), lines without one last.
// Blank lines go to the end.
const FIRST_NUMBER = /[-−]?\d[\d.,]*/;

export function sortLines(text: string, mode: SortMode, locale = 'en'): Step {
  if (mode === 'off') return { text, n: 0 };
  const { lines, end } = body(text);
  const collator = new Intl.Collator(locale, { numeric: true });
  const filled = lines.filter((l) => !blank(l));
  const blanks = lines.filter(blank);
  const numberOf = (line: string) => {
    const m = line.match(FIRST_NUMBER);
    return m ? parseNumber(m[0].replace(/[.,]$/, '')) : NaN;
  };
  let sorted: string[];
  if (mode === 'num') {
    sorted = filled
      .map((line) => ({ line, n: numberOf(line) }))
      .sort((a, b) => {
        const an = Number.isNaN(a.n);
        const bn = Number.isNaN(b.n);
        if (an !== bn) return an ? 1 : -1;
        if (!an && a.n !== b.n) return a.n - b.n;
        return collator.compare(a.line, b.line);
      })
      .map((x) => x.line);
  } else {
    sorted = [...filled].sort((a, b) => (mode === 'za' ? collator.compare(b, a) : collator.compare(a, b)));
  }
  const out = [...sorted, ...blanks];
  let n = 0;
  for (let i = 0; i < lines.length; i++) if (out[i] !== lines[i]) n++;
  return { text: out.join('\n') + end, n };
}

/** Every step that's on, in the fixed order, and what each changed. */
export function clean(input: string, steps: Steps, locale = 'en'): { text: string; changes: Changes } {
  let text = unixLines(input);
  const changes: Changes = { quotes: 0, trimmed: 0, spaces: 0, clutter: 0, stray: 0, joined: 0, empty: 0, cased: 0, dupes: 0, sorted: 0 };
  const run = (on: boolean, key: keyof Changes, step: (t: string) => Step) => {
    if (!on || !text) return;
    const r = step(text);
    text = r.text;
    changes[key] = r.n;
  };
  run(steps.quotes, 'quotes', plainQuotes);
  run(steps.trim, 'trimmed', trimLines);
  run(steps.spaces, 'spaces', collapseSpaces);
  if (steps.clutter && text) {
    const r = removeClutter(text);
    text = r.text;
    changes.clutter = r.lines;
    changes.stray = r.marks;
  }
  run(steps.join, 'joined', joinLines);
  run(steps.empty, 'empty', removeEmpty);
  run(steps.case !== 'keep', 'cased', (t) => setCase(t, steps.case, locale));
  run(steps.dupes, 'dupes', removeDuplicates);
  run(steps.sort !== 'off', 'sorted', (t) => sortLines(t, steps.sort, locale));
  return { text, changes };
}

/** Whether any step is on. */
export const anyStep = (s: Steps) => s.quotes || s.trim || s.spaces || s.clutter || s.join || s.empty || s.case !== 'keep' || s.dupes || s.sort !== 'off';
