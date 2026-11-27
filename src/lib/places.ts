// Places for Time zones and Sun & moon, one list (cities.ts) and one search: a city in English or
// German, by another name or by its country; any IANA zone by its name (for Time zones, where a
// zone is a place too); coordinates as people type them (decimal, with a decimal comma, with
// N/S/E/W or O, or in degrees, minutes and seconds), with the nearest city's zone as the first
// guess for them. The zones are the browser's own (Intl), so a zone it doesn't know is tried under
// its old name, else its city is left out. Plain TypeScript with erasable types, tested as it is.

import { CITIES, ALIASES, OLD_NAMES, OLD_IDS, type CityRow } from './cities.ts';
import { formatNumber, type DecimalMark } from './numbers.ts';

/** A city from the list, or typed coordinates ("here"). */
export interface City {
  id: string;
  name: { en: string; de: string };
  /** ISO country code; empty for typed coordinates. */
  country: string;
  lat: number;
  lon: number;
  zone: string;
}

/** A city, or a bare zone picked by its name ("tz:" and the zone), which has no coordinates. */
export interface Place {
  id: string;
  name: { en: string; de: string };
  country: string;
  zone: string;
  lat?: number;
  lon?: number;
}

// ── Zones ────────────────────────────────────────────────────────────────────────────────────

/** Whether a zone name works in this browser. */
export function zoneOk(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** The name this browser knows a zone by (its old one, for an older browser), or null. */
export const usable = (zone: string): string | null => (zoneOk(zone) ? zone : OLD_NAMES[zone] && zoneOk(OLD_NAMES[zone]) ? OLD_NAMES[zone] : null);

const canonicalCache = new Map<string, string>();
/** The name the browser resolves a zone to ("Asia/Kolkata" and "Asia/Calcutta" are one). */
export function canonical(zone: string): string {
  let c = canonicalCache.get(zone);
  if (c === undefined) {
    try {
      c = new Intl.DateTimeFormat('en-US', { timeZone: zone }).resolvedOptions().timeZone;
    } catch {
      c = zone;
    }
    canonicalCache.set(zone, c);
  }
  return c;
}

/** A zone's own words: "America/Argentina/Buenos_Aires" → "Buenos Aires". */
export const zoneCity = (zone: string) => (zone.split('/').pop() ?? zone).replace(/_/g, ' ');

let zoneList: string[] | null = null;
/** Every zone this browser knows, UTC among them. */
export function allZones(): string[] {
  if (!zoneList) {
    try {
      const list = (Intl as unknown as { supportedValuesOf(k: string): string[] }).supportedValuesOf('timeZone');
      zoneList = list.includes('UTC') ? list : ['UTC', ...list];
    } catch {
      zoneList = ['UTC'];
    }
  }
  return zoneList;
}

// ── The list ─────────────────────────────────────────────────────────────────────────────────

/** Lower case, without accents, "ß" as "ss", separators as spaces. */
export const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/[/_\-.,’']+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const slug = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export const cityId = (c: CityRow) => slug(c[0]);

/** Every city whose zone this browser knows (an old name stands in for a new one). */
export const PLACES: City[] = CITIES.flatMap((c) => {
  const zone = usable(c[5]);
  return zone ? [{ id: cityId(c), name: { en: c[0], de: c[1] || c[0] }, country: c[2], lat: c[3], lon: c[4], zone }] : [];
});

/** A city from its id (an old id finds it too). */
export const cityById = (id: string): City | null => PLACES.find((p) => p.id === (OLD_IDS[id] ?? id)) ?? null;

const bare = (zone: string): Place => ({ id: `tz:${zone}`, name: { en: zoneCity(zone), de: zoneCity(zone) }, country: '', zone });

/** A place from its id; a bare zone ("tz:Asia/Tokyo") becomes a place of its own. */
export function placeById(id: string): Place | null {
  if (id.startsWith('tz:')) {
    const zone = usable(id.slice(3));
    return zone ? bare(zone) : null;
  }
  return cityById(id);
}

const folded = new Map(PLACES.map((p) => [p.id, [fold(p.name.en), fold(p.name.de), ...(ALIASES[p.name.en] ?? []).map(fold)]]));

/** The city for a zone: the one the zone is named after (by any of its names), else its first. */
export function cityForZone(zone: string): City | null {
  const same = PLACES.filter((p) => canonical(p.zone) === canonical(zone));
  const named = fold(zoneCity(zone));
  return same.find((p) => folded.get(p.id)!.includes(named)) ?? same[0] ?? null;
}

/** The place for a zone: its city, else the zone itself. */
export const placeForZone = (zone: string): Place => cityForZone(zone) ?? bare(zone);

// ── Country names ────────────────────────────────────────────────────────────────────────────

function displayNames(lang: string) {
  try {
    return new Intl.DisplayNames([lang], { type: 'region' });
  } catch {
    return null;
  }
}
const NAMES = { en: displayNames('en'), de: displayNames('de') };

/** A country's name in a language ("Vereinigte Staaten"); empty for none. */
export const countryIn = (code: string, lang: 'en' | 'de') => (code ? (NAMES[lang]?.of(code) ?? code) : '');

const countries = new Map<string, string[]>();
const countryWords = (code: string) => {
  let c = countries.get(code);
  if (!c) countries.set(code, (c = [countryIn(code, 'en'), countryIn(code, 'de')].map(fold)));
  return c;
};

// ── Finding ──────────────────────────────────────────────────────────────────────────────────

/**
 * Places for what's typed, best first: a name that is it (English, German or another name), one
 * that starts with it, one with a word that does, then the country (three letters on), then the
 * zone's name. In a country the list's order is the size order; elsewhere the alphabet. With
 * `zones`, the zones by name follow, for anywhere the list has no city ("ushuaia", "utc").
 */
export function findPlaces(query: string, { zones = false, limit = 8 }: { zones?: boolean; limit?: number } = {}): Place[] {
  const q = fold(query);
  if (!q) return [];
  const scored: { p: City; s: number }[] = [];
  for (const p of PLACES) {
    const ns = folded.get(p.id)!;
    let s = -1;
    if (ns.some((n) => n === q)) s = 0;
    else if (ns.some((n) => n.startsWith(q))) s = 1;
    else if (ns.some((n) => n.split(' ').some((word) => word.startsWith(q)))) s = 2;
    else if (q.length >= 3 && countryWords(p.country).some((c) => c.startsWith(q) || c.split(' ').some((word) => word.startsWith(q)))) s = 3;
    else if (q.length >= 3 && (fold(p.zone).includes(q) || fold(canonical(p.zone)).includes(q))) s = 4;
    if (s >= 0) scored.push({ p, s });
  }
  scored.sort((a, b) => a.s - b.s || (a.s === 3 ? 0 : a.p.name.en.localeCompare(b.p.name.en)));
  const out: Place[] = scored.map((x) => x.p);
  if (zones && out.length < limit) {
    // A zone may come under its old name too: one place per zone.
    const covered = new Set(out.map((p) => canonical(p.zone)));
    for (const zone of allZones()) {
      if (covered.has(canonical(zone)) || !fold(zone).includes(q)) continue;
      out.push(bare(zone));
      covered.add(canonical(zone));
    }
  }
  return out.slice(0, limit);
}

/** The city nearest to a point, by great-circle distance. */
export function nearest(lat: number, lon: number): City {
  const r = Math.PI / 180;
  let best = PLACES[0];
  let bestD = Infinity;
  for (const p of PLACES) {
    const a = Math.sin(((p.lat - lat) * r) / 2) ** 2 + Math.cos(lat * r) * Math.cos(p.lat * r) * Math.sin(((p.lon - lon) * r) / 2) ** 2;
    if (a < bestD) {
      bestD = a;
      best = p;
    }
  }
  return best;
}

// ── Coordinates ──────────────────────────────────────────────────────────────────────────────

const NUM = String.raw`[+-]?\d{1,3}(?:[.,]\d+)?`;
const PART = String.raw`\d{1,2}(?:[.,]\d+)?`;
const ONE = new RegExp(String.raw`(${NUM})\s*°?\s*(?:(${PART})\s*['′’]\s*(?:(${PART})\s*(?:["″”]|'')\s*)?)?([NSEWO](?![\p{L}]))?`, 'giu');

/** Latitude and longitude from what's typed, or null. */
export function parseCoords(text: string): { lat: number; lon: number } | null {
  const s = text.trim().replace(/[−–]/g, '-');
  if (!s || !/\d/.test(s)) return null;
  const found = [...s.matchAll(ONE)];
  if (found.length !== 2) return null;
  if (!/^[\s,;/]*$/.test(s.replace(ONE, ''))) return null;
  const num = (x: string | undefined) => (x ? Number(x.replace(',', '.')) : 0);
  const read = (m: RegExpMatchArray) => {
    const deg = num(m[1]);
    const v = Math.abs(deg) + num(m[2]) / 60 + num(m[3]) / 3600;
    const hemi = (m[4] ?? '').toUpperCase();
    const negative = m[1].startsWith('-') || hemi === 'S' || hemi === 'W';
    return { v: Math.round((negative ? -v : v) * 1e6) / 1e6, hemi };
  };
  let [a, b] = found.map(read);
  if ('EWO'.includes(a.hemi) && a.hemi && 'NS'.includes(b.hemi) && b.hemi) [a, b] = [b, a];
  if ((a.hemi && !'NS'.includes(a.hemi)) || (b.hemi && !'EWO'.includes(b.hemi))) return null;
  if (Math.abs(a.v) > 90 || Math.abs(b.v) > 180) return null;
  return { lat: a.v, lon: b.v };
}

const HEMI = { en: ['N', 'S', 'E', 'W'], de: ['N', 'S', 'O', 'W'] };

/** "52.52° N, 13.40° E" ("13,40° O" in German), with the setting's decimal mark. */
export function coordsText(lat: number, lon: number, lang: 'en' | 'de', mark: DecimalMark): string {
  const [n, s, e, w] = HEMI[lang];
  const deg = (x: number) => formatNumber(Math.abs(x), mark, { min: 2, max: 2 });
  return `${deg(lat)}° ${lat < 0 ? s : n}, ${deg(lon)}° ${lon < 0 ? w : e}`;
}
