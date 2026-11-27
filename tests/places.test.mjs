// The places of Time zones and Sun & moon (lib/places.ts, lib/cities.ts): one list, one search.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CITIES, ALIASES } from '../src/lib/cities.ts';
import { PLACES, cityId, cityById, placeById, placeForZone, cityForZone, findPlaces, nearest, parseCoords, coordsText, zoneOk, usable, countryIn } from '../src/lib/places.ts';

test('the list: every zone known, coordinates to two decimals, ids unique', () => {
  assert.ok(CITIES.length >= 300, `${CITIES.length} cities`);
  assert.equal(PLACES.length, CITIES.length, 'none left out');
  for (const [en, , country, lat, lon, zone] of CITIES) {
    assert.ok(Math.abs(lat) <= 90 && Math.abs(lon) <= 180, en);
    assert.equal(Math.round(lat * 100) / 100, lat, en);
    assert.equal(Math.round(lon * 100) / 100, lon, en);
    assert.match(country, /^[A-Z]{2}$/, en);
    assert.ok(zoneOk(zone), `${en}: ${zone}`);
  }
  assert.equal(new Set(CITIES.map((c) => cityId(c))).size, CITIES.length, 'ids are unique');
  for (const en of Object.keys(ALIASES)) assert.ok(CITIES.some((c) => c[0] === en), `an alias for ${en}`);
  assert.equal(usable('Not/AZone'), null);
});

test('each city sits where its coordinates say: its zone near its longitude, a neighbour near it', () => {
  // A slip in a coordinate puts a city on another continent, or across the date line.
  const r = Math.PI / 180;
  const hours = (zone) => {
    const name = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'shortOffset' }).formatToParts(Date.UTC(2026, 0, 15)).find((x) => x.type === 'timeZoneName').value;
    const m = /GMT(?:([+-])(\d+)(?::(\d+))?)?/.exec(name);
    return m[1] ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) + Number(m[3] ?? 0) / 60) : 0;
  };
  for (const p of PLACES) {
    const off = Math.abs((((p.lon / 15 - hours(p.zone)) % 24) + 36) % 24 - 12);
    assert.ok(off <= 3, `${p.name.en}: ${p.lon}° is ${off.toFixed(1)} h from ${p.zone}`);
    const km = (q) => 6371 * 2 * Math.asin(Math.sqrt(Math.sin(((q.lat - p.lat) * r) / 2) ** 2 + Math.cos(p.lat * r) * Math.cos(q.lat * r) * Math.sin(((q.lon - p.lon) * r) / 2) ** 2));
    const next = Math.min(...PLACES.filter((q) => q !== p).map(km));
    assert.ok(next < 3000, `${p.name.en}: ${Math.round(next)} km to the next city`);
  }
});

test('found in English, German, by another name, by country, and any zone by name', () => {
  const names = (q, zones = true) => findPlaces(q, { zones }).map((p) => p.name.en);
  assert.equal(names('new y')[0], 'New York');
  assert.equal(names('münchen')[0], 'Munich');
  assert.equal(names('munchen')[0], 'Munich', 'without the umlaut');
  assert.equal(names('münch')[0], 'Munich');
  assert.equal(findPlaces('munich')[0].name.de, 'München');
  assert.equal(names('Tokio')[0], 'Tokyo');
  assert.equal(names('sao paulo')[0], 'São Paulo');
  assert.equal(names('kiew')[0], 'Kyiv', 'another name');
  assert.equal(names('bombay')[0], 'Mumbai');
  assert.equal(findPlaces('zurich')[0].name.de, 'Zürich');
  assert.equal(names('kapstadt')[0], 'Cape Town');
  assert.equal(names('japan')[0], 'Tokyo', 'by country, the biggest first');
  assert.ok(names('Japan').includes('Osaka'));
  assert.ok(names('vereinigte staaten').length > 0, 'by country in German');
  assert.ok(findPlaces('Asia/Kolkata', { zones: true }).some((p) => p.zone === 'Asia/Kolkata'));
  const rare = findPlaces('ushuaia', { zones: true });
  assert.equal(rare[0].id, 'tz:America/Argentina/Ushuaia', 'a zone with no city in the list');
  assert.equal(rare[0].name.en, 'Ushuaia');
  assert.equal(findPlaces('ushuaia').length, 0, 'zones only where they’re asked for');
  assert.ok(findPlaces('utc', { zones: true }).some((p) => p.zone === 'UTC'));
  assert.equal(findPlaces('calcutta', { zones: true }).filter((p) => p.id.startsWith('tz:')).length, 0, 'no second Kolkata under its old name');
  assert.deepEqual(findPlaces(''), []);
  assert.deepEqual(findPlaces('xyzzy', { zones: true }), []);
  assert.ok(findPlaces('a', { zones: true }).length <= 8);
});

test('places by id and for a zone', () => {
  assert.equal(placeById('new-york').zone, 'America/New_York');
  assert.equal(placeById('sao-paulo').name.en, 'São Paulo');
  assert.equal(placeById('tz:America/Argentina/Ushuaia').name.en, 'Ushuaia');
  assert.equal(placeById('tz:America/Argentina/Ushuaia').lat, undefined, 'a bare zone has no coordinates');
  assert.equal(placeById('tz:Nowhere/Land'), null);
  assert.equal(placeById('atlantis'), null);
  assert.equal(placeById('new-delhi').name.en, 'Delhi', 'Time zones’ old id');
  assert.equal(cityById('berlin').lat, 52.52);
  assert.equal(placeForZone('Europe/Berlin').name.en, 'Berlin', 'the city the zone is named after');
  assert.equal(placeForZone('America/Detroit').name.en, 'Detroit');
  assert.equal(placeForZone('Asia/Calcutta').name.en, 'Kolkata', 'an old name finds the city by its other name');
  assert.equal(placeForZone('America/Argentina/Ushuaia').id, 'tz:America/Argentina/Ushuaia');
  assert.equal(cityForZone('America/Argentina/Ushuaia'), null);
  assert.equal(countryIn('DE', 'de'), 'Deutschland');
  assert.equal(countryIn('', 'en'), '');
});

test('typed coordinates, the nearest city for a zone, and coordinates written out', () => {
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
  // Potsdam's coordinates are Berlin's zone; Sydney's suburbs Sydney's.
  assert.equal(nearest(52.39, 13.06).zone, 'Europe/Berlin');
  assert.equal(nearest(-33.9, 151.1).zone, 'Australia/Sydney');
  assert.equal(nearest(47.6, -122.3).name.en, 'Seattle', 'a city only Time zones had');
  assert.equal(coordsText(-33.87, 151.21, 'en', 'point'), '33.87° S, 151.21° E');
  assert.equal(coordsText(52.52, 13.4, 'de', 'comma'), '52,52° N, 13,40° O');
  assert.equal(coordsText(52.52, -13.4, 'en', 'comma'), '52,52° N, 13,40° W', 'the setting’s mark, whatever the language');
});
