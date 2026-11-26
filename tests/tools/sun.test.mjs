import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sunDay, sunHeight, sunAt, moonEcliptic, moonRise, nextPhases, phase, phaseName, phaseTime } from '../../src/tools/sun/sun.ts';
import { CITIES } from '../../src/tools/sun/cities.ts';
import { parseCoords, findCities, nearest, placeOf, cityId } from '../../src/tools/sun/places.ts';
import { zonedToUtc } from '../../src/tools/zones/zones.ts';

const MIN = 60_000;
const at = (date, hhmm, zone) => zonedToUtc(date, Number(hhmm.slice(0, 2)), Number(hhmm.slice(3, 5)), zone);
const near = (got, want, tolMin, label) => {
  assert.equal(typeof got, 'number', `${label}: ${got}`);
  assert.ok(Math.abs(got - want) <= tolMin * MIN, `${label}: ${new Date(got).toISOString()} vs ${new Date(want).toISOString()}`);
};
const day = (date, lat, lon, zone) => sunDay(zonedToUtc(date, 12, 0, zone), lat, lon);

test('sunrise and sunset against NOAA’s calculator, within a minute', () => {
  const cases = [
    // place, lat, lon, zone, date, sunrise, sunset (local)
    ['Berlin', 52.52, 13.4, 'Europe/Berlin', '2026-06-21', '04:43', '21:33'],
    ['Berlin', 52.52, 13.4, 'Europe/Berlin', '2026-12-21', '08:15', '15:54'],
    ['New York', 40.71, -74.01, 'America/New_York', '2026-12-21', '07:17', '16:32'],
    ['Sydney', -33.87, 151.21, 'Australia/Sydney', '2026-06-21', '07:00', '16:54'],
    ['Honolulu', 21.31, -157.86, 'Pacific/Honolulu', '2026-03-20', '06:35', '18:43'],
  ];
  for (const [name, lat, lon, zone, date, rise, set] of cases) {
    const d = day(date, lat, lon, zone);
    near(d.rise, at(date, rise, zone), 1, `${name} ${date} sunrise`);
    near(d.set, at(date, set, zone), 1, `${name} ${date} sunset`);
  }
  // Berlin's longest day: solar noon at 13:08 CEST, 16 h 50 min of daylight, civil dawn 03:53.
  const b = day('2026-06-21', 52.52, 13.4, 'Europe/Berlin');
  near(b.noon, at('2026-06-21', '13:08', 'Europe/Berlin'), 1, 'noon');
  assert.ok(Math.abs(b.length - (16 * 60 + 50) * MIN) < 2 * MIN);
  near(b.dawn.civil, at('2026-06-21', '03:53', 'Europe/Berlin'), 1, 'civil dawn');
  // No astronomical night in Berlin in June: the sun stays above −18° all night.
  assert.equal(b.dawn.astronomical, 'above');
  assert.equal(b.dusk.astronomical, 'above');
});

test('the same as NOAA’s spreadsheet, its closed form from the noon declination', () => {
  // The spreadsheet's way: one hour angle from the declination at noon, ± about a minute from ours.
  for (const [lat, lon, date] of [[48.14, 11.58, '2026-03-20'], [-23.55, -46.63, '2026-09-01'], [60.17, 24.94, '2026-11-26'], [1.35, 103.82, '2026-07-04']]) {
    const d = sunDay(Date.parse(`${date}T12:00:00Z`) - lon * 240_000, lat, lon);
    const { decl } = sunAt(d.noon);
    const rad = Math.PI / 180;
    const ha = Math.acos(Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(decl * rad)) - Math.tan(lat * rad) * Math.tan(decl * rad)) / rad;
    near(d.rise, d.noon - ha * 4 * MIN, 1.5, `${lat} ${date} rise`);
    near(d.set, d.noon + ha * 4 * MIN, 1.5, `${lat} ${date} set`);
  }
});

test('the midnight sun, the polar night, and a sunset after midnight', () => {
  const summer = day('2026-06-21', 69.65, 18.96, 'Europe/Oslo');
  assert.equal(summer.polar, 'day');
  assert.equal(summer.rise, 'above');
  assert.equal(summer.length, 86_400_000);
  const winter = day('2026-12-21', 69.65, 18.96, 'Europe/Oslo');
  assert.equal(winter.polar, 'night');
  assert.equal(winter.rise, 'below');
  assert.equal(winter.length, 0);
  // Civil twilight still comes at noon: the sun reaches −6° in Tromsø.
  assert.equal(typeof winter.dawn.civil, 'number');
  // Reykjavík on 21 June: up at 02:55, down at 00:04 the next morning.
  const r = day('2026-06-21', 64.15, -21.94, 'Atlantic/Reykjavik');
  near(r.rise, at('2026-06-21', '02:55', 'Atlantic/Reykjavik'), 1, 'Reykjavík rise');
  near(r.set, at('2026-06-22', '00:04', 'Atlantic/Reykjavik'), 1, 'Reykjavík set');
});

test('golden and blue hour: the sun between −4° and +6°, between −6° and −4°', () => {
  const b = day('2026-09-23', 52.52, 13.4, 'Europe/Berlin');
  const g = b.golden.evening;
  assert.ok(Math.abs(sunHeight(g.from, 52.52, 13.4) - 6) < 0.01);
  assert.ok(Math.abs(sunHeight(g.to, 52.52, 13.4) + 4) < 0.01);
  const blue = b.blue.morning;
  assert.ok(Math.abs(sunHeight(blue.from, 52.52, 13.4) + 6) < 0.01);
  assert.ok(Math.abs(sunHeight(blue.to, 52.52, 13.4) + 4) < 0.01);
  assert.equal(blue.to, b.golden.morning.from, 'the blue hour ends where the golden begins');
  assert.ok(g.to - g.from > 40 * MIN && g.to - g.from < 80 * MIN);
  // In Tromsø in December the sun never reaches +6°: the golden hour runs through noon.
  const t = day('2026-12-01', 69.65, 18.96, 'Europe/Oslo');
  assert.equal(t.golden.morning.to, null);
  assert.equal(t.golden.evening.from, null);
});

test('the moon: Meeus’s example 47.a, and its rise and set', () => {
  const m = moonEcliptic((2448724.5 - 2451545) / 36525);
  assert.ok(Math.abs(m.geometric - 133.162655) < 0.002, `${m.geometric}`);
  assert.ok(Math.abs(m.beta + 3.229126) < 0.002, `${m.beta}`);
  assert.ok(Math.abs(m.dist - 368409.7) < 30, `${m.dist}`);
  // Berlin, 21 June 2026: a first-quarter moon rises after noon and set just after midnight.
  const r = moonRise(at('2026-06-21', '00:00', 'Europe/Berlin'), at('2026-06-22', '00:00', 'Europe/Berlin'), 52.52, 13.4);
  near(r.rise, at('2026-06-21', '12:43', 'Europe/Berlin'), 5, 'moonrise');
  near(r.set, at('2026-06-21', '00:41', 'Europe/Berlin'), 5, 'moonset');
  assert.equal(r.always, null);
});

test('2026’s full and new moons, within a few minutes of the published times', () => {
  const FULL = ['01-03T10:03', '02-01T22:09', '03-03T11:38', '04-02T02:12', '05-01T17:23', '05-31T08:45', '06-29T23:57', '07-29T14:36', '08-28T04:18', '09-26T16:49', '10-26T04:12', '11-24T14:53', '12-24T01:28'];
  const NEW = ['01-18T19:52', '02-17T12:01', '03-19T01:23', '04-17T11:52', '05-16T20:01', '06-15T02:54', '07-14T09:43', '08-12T17:37', '09-11T03:27', '10-10T15:50', '11-09T07:02', '12-09T00:52'];
  for (const [list, angle] of [[FULL, 180], [NEW, 0]]) {
    for (const when of list) {
      const want = Date.parse(`2026-${when}:00Z`);
      near(phaseTime(want - 5 * 86_400_000, angle), want, 10, `${angle} ${when}`);
    }
  }
  // The lit part and the age at full and new moon.
  const full = phase(Date.parse('2026-01-03T10:03:00Z'));
  assert.ok(full.lit > 0.99, `${full.lit}`);
  assert.ok(Math.abs(full.age - 14.8) < 1.2, `${full.age}`);
  assert.ok(phase(Date.parse('2026-01-18T19:52:00Z')).lit < 0.01);
  // Names: on the day of the full moon, its own; a week after the new moon, waxing.
  const name = phaseName(Date.parse('2026-01-03T00:00:00Z'), Date.parse('2026-01-04T00:00:00Z'), full);
  assert.equal(name.name, 'full');
  const later = Date.parse('2026-01-23T12:00:00Z');
  assert.equal(phaseName(later - 43_200_000, later + 43_200_000, phase(later)).name, 'waxingCrescent');
  assert.deepEqual(nextPhases(Date.parse('2026-01-01T00:00:00Z')).map((p) => p.name), ['full', 'lastQuarter', 'new', 'firstQuarter']);
});

test('places: the list, typed coordinates, the nearest city for a zone', () => {
  assert.ok(CITIES.length > 200);
  for (const [en, , country, lat, lon, zone] of CITIES) {
    assert.ok(Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && /^[A-Z]{2}$/.test(country) && zone.includes('/'), en);
    assert.equal(Math.round(lat * 100) / 100, lat, en);
  }
  assert.equal(new Set(CITIES.map((c) => cityId(c))).size, CITIES.length, 'ids are unique');
  // German names, English names, other names.
  assert.equal(findCities('münch')[0].name.en, 'Munich');
  assert.equal(findCities('munich')[0].name.de, 'München');
  assert.equal(findCities('kiew')[0].name.en, 'Kyiv');
  assert.equal(findCities('zurich')[0].name.de, 'Zürich');
  assert.equal(findCities('xyzzy').length, 0);
  // Coordinates as people type them.
  assert.deepEqual(parseCoords('52.52, 13.40'), { lat: 52.52, lon: 13.4 });
  assert.deepEqual(parseCoords('52,52 13,40'), { lat: 52.52, lon: 13.4 });
  assert.deepEqual(parseCoords('52.52N 13.40E'), { lat: 52.52, lon: 13.4 });
  assert.deepEqual(parseCoords('33.87 S, 151.21 E'), { lat: -33.87, lon: 151.21 });
  assert.deepEqual(parseCoords('40.71, -74.01'), { lat: 40.71, lon: -74.01 });
  const dms = parseCoords('52° 31′ 12″ N, 13° 24′ 18″ O');
  assert.ok(Math.abs(dms.lat - 52.52) < 0.001 && Math.abs(dms.lon - 13.405) < 0.001);
  assert.equal(parseCoords('Berlin'), null);
  assert.equal(parseCoords('95, 10'), null);
  assert.equal(parseCoords('10, 190'), null);
  // A zone guessed from the nearest city: Potsdam's coordinates are Berlin's zone.
  assert.equal(nearest(52.39, 13.06).zone, 'Europe/Berlin');
  assert.equal(nearest(-33.9, 151.1).zone, 'Australia/Sydney');
  assert.equal(placeOf('berlin').lat, 52.52);
});
