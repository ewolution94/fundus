// The places of F-511 Sun & moon: the cities (cities.ts) found by what's typed, in English or
// German, by another name or by their country; coordinates as people type them (decimal, with a
// decimal comma, with N/S/E/W or O, or in degrees, minutes and seconds); and the city nearest to
// typed coordinates, whose zone is the first guess for them. Plain TypeScript with erasable types.

import { CITIES, ALIASES, type City } from './cities.ts';
import { fold, usable } from '../zones/zones.ts';

export interface Place {
  /** A city's slug; "here" for typed coordinates. */
  id: string;
  name: { en: string; de: string };
  country: string;
  lat: number;
  lon: number;
  zone: string;
}

const slug = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export const cityId = (c: City) => slug(c[0]);

/** Every city whose zone this browser knows (an old name stands in for a new one). */
export const PLACES: Place[] = CITIES.flatMap((c) => {
  const zone = usable(c[5]);
  return zone ? [{ id: cityId(c), name: { en: c[0], de: c[1] || c[0] }, country: c[2], lat: c[3], lon: c[4], zone }] : [];
});

export const placeOf = (id: string): Place | null => PLACES.find((p) => p.id === id) ?? null;

function names(lang: string) {
  try {
    return new Intl.DisplayNames([lang], { type: 'region' });
  } catch {
    return null;
  }
}
const EN = names('en');
const DE = names('de');
const countries = (code: string) => [EN?.of(code) ?? code, DE?.of(code) ?? code].map(fold);
const folded = new Map(PLACES.map((p) => [p.id, [fold(p.name.en), fold(p.name.de), ...(ALIASES[p.name.en] ?? []).map(fold)]]));

/** Cities for what's typed, best first: a name that is it, starts with it, has a word that does, then the country. */
export function findCities(query: string, limit = 8): Place[] {
  const q = fold(query);
  if (!q) return [];
  const scored: { p: Place; s: number }[] = [];
  for (const p of PLACES) {
    const ns = folded.get(p.id)!;
    let s = -1;
    if (ns.some((n) => n === q)) s = 0;
    else if (ns.some((n) => n.startsWith(q))) s = 1;
    else if (ns.some((n) => n.split(' ').some((word) => word.startsWith(q)))) s = 2;
    else if (q.length >= 3 && countries(p.country).some((c) => c === q || c.startsWith(q))) s = 3;
    if (s >= 0) scored.push({ p, s });
  }
  // In a country, the list's order is the size order; elsewhere the alphabet.
  scored.sort((a, b) => a.s - b.s || (a.s === 3 ? 0 : a.p.name.en.localeCompare(b.p.name.en)));
  return scored.slice(0, limit).map((x) => x.p);
}

/** The city nearest to a point, by great-circle distance. */
export function nearest(lat: number, lon: number): Place {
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
