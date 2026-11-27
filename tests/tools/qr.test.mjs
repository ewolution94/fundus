import { test } from 'node:test';
import assert from 'node:assert/strict';
import jsQR from 'jsqr';
import { encode } from 'uqr';
import { link, looksLikeLink, wifi, wifiEscape, vcard, vEscape, matrix, svgPath, svgFile, pixels, scaleFor, parseScanned, parseWifi, parseContact, scannedText, QUIET, TooLong } from '../../src/tools/qr/qr.ts';
import { shapes, lookPath, lookSvgFile, logoArea, alignments, raster, squareEdges, wellFormed, PLAIN, LOGO_MAX } from '../../src/tools/qr/qr.ts';

/** Makes a code and reads it back, the way the Scan side does. */
function roundTrip(text, ecc = 'M', scale = 4) {
  const m = matrix(text, ecc);
  const { data, width, height } = pixels(m, scale);
  const code = jsQR(data, width, height);
  assert.ok(code, `jsQR found no code for ${JSON.stringify(text)}`);
  return scannedText(code);
}

test('links: https:// added when someone types just the address, a scheme kept', () => {
  assert.equal(link('  example.com/path '), 'https://example.com/path');
  assert.equal(link('http://example.com'), 'http://example.com');
  assert.equal(link('mailto:a@b.de'), 'mailto:a@b.de');
  assert.equal(link(''), '');
  assert.ok(looksLikeLink('ewolution.cloud'));
  assert.ok(looksLikeLink('https://x.y/z?a=1'));
  assert.ok(!looksLikeLink('just words'));
  assert.ok(!looksLikeLink('nodot'));
});

test('Wi-Fi: \\ ; , : and " escaped with a backslash', () => {
  assert.equal(wifiEscape('a\\b;c,d:e"f'), 'a\\\\b\\;c\\,d\\:e\\"f');
  assert.equal(wifi({ ssid: 'Café;Guest', password: 'p:a,s"s\\', auth: 'WPA', hidden: false }), 'WIFI:T:WPA;S:Café\\;Guest;P:p\\:a\\,s\\"s\\\\;;');
  assert.equal(wifi({ ssid: 'Open', password: 'ignored', auth: 'nopass', hidden: true }), 'WIFI:T:nopass;S:Open;H:true;;');
  assert.equal(wifi({ ssid: 'Old', password: '12345', auth: 'WEP', hidden: false }), 'WIFI:T:WEP;S:Old;P:12345;;');
});

test('Wi-Fi read back: escapes undone, every field as it was made', () => {
  const nets = [
    { ssid: 'Café;Guest', password: 'p:a,s"s\\;', auth: 'WPA', hidden: false },
    { ssid: 'Hidden:One', password: '', auth: 'nopass', hidden: true },
    { ssid: 'Old', password: 'ab,cd', auth: 'WEP', hidden: false },
  ];
  for (const net of nets) assert.deepEqual(parseWifi(wifi(net)), net);
  assert.deepEqual(parseWifi('WIFI:S:"0123456789";T:WPA;P:"secret";;'), { ssid: '0123456789', password: 'secret', auth: 'WPA', hidden: false }, 'fields in any order, quoted values');
  assert.equal(parseWifi('WIFI:T:WPA;;'), null, 'no network name, no network');
});

test('vCard 3.0: \\ , ; and line breaks escaped, a colon left alone, CRLF lines', () => {
  assert.equal(vEscape('a\\b,c;d:e\nf'), 'a\\\\b\\,c\\;d:e\\nf');
  const card = vcard({ first: 'Erika', last: 'Muster;mann', phone: '+49 30 123456', email: 'erika@example.com', org: 'Fundus, GmbH' });
  assert.equal(
    card,
    ['BEGIN:VCARD', 'VERSION:3.0', 'N:Muster\\;mann;Erika;;;', 'FN:Erika Muster\\;mann', 'ORG:Fundus\\, GmbH', 'TEL;TYPE=CELL:+49 30 123456', 'EMAIL:erika@example.com', 'END:VCARD'].join('\r\n'),
  );
  assert.ok(!vcard({ first: 'A', last: '', phone: '', email: '', org: '' }).includes('TEL'), 'empty fields stay out');
  assert.match(vcard({ first: '', last: '', phone: '1', email: '', org: 'Only Org' }), /\r\nFN:Only Org\r\n/, 'a card needs a name: the organisation stands in');
});

test('a contact read back, with escapes undone', () => {
  const card = vcard({ first: 'Erika', last: 'Muster;mann', phone: '+49 30 123456', email: 'erika@example.com', org: 'Fundus, GmbH' });
  assert.deepEqual(parseContact(card), [
    { key: 'name', value: 'Erika Muster;mann' },
    { key: 'org', value: 'Fundus, GmbH' },
    { key: 'phone', value: '+49 30 123456' },
    { key: 'email', value: 'erika@example.com' },
  ]);
  assert.deepEqual(parseContact('MECARD:N:Doe,John;TEL:123;EMAIL:j@d.com;;'), [
    { key: 'name', value: 'John Doe' },
    { key: 'phone', value: '123' },
    { key: 'email', value: 'j@d.com' },
  ]);
});

test('what a scanned code holds: a link, Wi-Fi, a contact, or text', () => {
  assert.deepEqual(parseScanned('https://ewolution.cloud/x?y=1'), { kind: 'link', url: 'https://ewolution.cloud/x?y=1' });
  assert.equal(parseScanned('WIFI:T:WPA;S:Home;P:pw;;').kind, 'wifi');
  assert.equal(parseScanned('BEGIN:VCARD\r\nVERSION:3.0\r\nFN:A\r\nEND:VCARD').kind, 'contact');
  assert.deepEqual(parseScanned('javascript:alert(1)'), { kind: 'text', text: 'javascript:alert(1)' }, 'only http(s) is a link');
  assert.deepEqual(parseScanned('Hello there'), { kind: 'text', text: 'Hello there' });
});

test('made and read back: links, Wi-Fi, contacts, umlauts and emoji, every error correction level', () => {
  const card = vcard({ first: 'Jürgen', last: 'Groß', phone: '+49 1', email: 'j@g.de', org: 'Bäckerei; Süß' });
  const net = wifi({ ssid: 'Gäste;WLAN', password: 'pa:ss,wö"rd', auth: 'WPA', hidden: true });
  for (const text of ['https://ewolution.cloud', net, card, 'Grüße 👋🏽 aus Köln', '12345678901234567890', 'HELLO WORLD']) {
    for (const ecc of ['L', 'M', 'Q', 'H']) assert.equal(roundTrip(text, ecc), text, `${ecc}: ${text}`);
  }
  assert.deepEqual(parseScanned(roundTrip(net)), { kind: 'wifi', ssid: 'Gäste;WLAN', password: 'pa:ss,wö"rd', auth: 'WPA', hidden: true });
});

test('the quiet zone: four light modules on every side', () => {
  const m = matrix('https://example.com', 'M');
  assert.equal(m.size, m.modules.length);
  assert.equal(m.size, 17 + 4 * m.version + 2 * QUIET);
  for (let i = 0; i < m.size; i++) {
    for (let q = 0; q < QUIET; q++) {
      assert.ok(!m.modules[q][i] && !m.modules[m.size - 1 - q][i] && !m.modules[i][q] && !m.modules[i][m.size - 1 - q], `module at ${q},${i} in the quiet zone`);
    }
  }
  assert.ok(m.modules[QUIET][QUIET], 'the finder pattern starts right after it');
});

test('more error correction, a bigger code; too much text, a clear error', () => {
  assert.ok(matrix('https://example.com/a/longer/path', 'H').size > matrix('https://example.com/a/longer/path', 'L').size);
  assert.throws(() => matrix('x'.repeat(3000), 'H'), TooLong);
  assert.doesNotThrow(() => matrix('a\ud800b', 'L'), 'a lone surrogate doesn’t break it');
});

test('the SVG: one path whose rectangles cover exactly the dark modules', () => {
  const m = matrix('Fundus', 'Q');
  const d = svgPath(m);
  const covered = new Set();
  for (const [, x, y, run] of d.matchAll(/M(\d+) (\d+)h(\d+)v1h-\3z/g)) for (let k = 0; k < Number(run); k++) covered.add(`${Number(x) + k},${y}`);
  const dark = new Set();
  m.modules.forEach((row, y) => row.forEach((on, x) => on && dark.add(`${x},${y}`)));
  assert.deepEqual([...covered].sort(), [...dark].sort());
  const file = svgFile(m);
  assert.match(file, /^<\?xml[^>]+>\n<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 (\d+) \1"/);
  assert.match(file, /shape-rendering="crispEdges"/);
  assert.match(file, /<rect width="\d+" height="\d+" fill="#ffffff"\/>/, 'a white ground, so it scans on any paper or screen');
});

test('the PNG’s pixels: whole pixels per module, about 1000 wide', () => {
  const m = matrix('https://example.com', 'M');
  const scale = scaleFor(m.size);
  assert.equal(Number.isInteger(scale), true);
  const { data, width } = pixels(m, scale);
  assert.ok(width >= 1000 && width < 1000 + m.size, String(width));
  const at = (x, y) => data[(y * width + x) * 4];
  assert.equal(at(0, 0), 255, 'the quiet zone is white');
  assert.equal(at(QUIET * scale, QUIET * scale), 0, 'the finder’s corner is black');
  assert.equal(at(QUIET * scale - 1, QUIET * scale), 255, 'and sharp: the pixel before it is white');
  assert.equal(scaleFor(300), 4, 'never under four pixels a module');
});

test('bytes that aren’t UTF-8 are read as Latin-1 rather than lost', () => {
  assert.equal(scannedText({ data: '', binaryData: [0x47, 0x72, 0xfc, 0xdf, 0x65] }), 'Grüße');
  assert.equal(scannedText({ data: 'plain', binaryData: [] }), 'plain');
});

// ── The look ───────────────────────────────────────────────────────────────────────────────

const DOTS = ['square', 'rounded', 'dots', 'lines'];
const CORNERS = ['square', 'rounded', 'round'];

/** A look drawn (each pixel by its centre) and read back with jsQR. */
function looksBack(text, ecc, look, scale) {
  const m = matrix(text, ecc);
  const { data, width, height } = raster(m, look, scale, look.logo);
  const code = jsQR(data, width, height, { inversionAttempts: 'dontInvert' });
  return code ? scannedText(code) : null;
}

test('every dot shape with every corner shape reads back, from a short link to a long text', () => {
  const texts = ['https://ewolution.cloud', 'WIFI:T:WPA;S:Café\\;Gäste;P:pa\\:ss;H:true;;', 'Grüße aus dem Fundus 👋 '.repeat(8)];
  for (const text of texts)
    for (const ecc of ['L', 'M', 'H'])
      for (const dots of DOTS)
        for (const corners of CORNERS)
          for (const scale of [4, 7]) assert.equal(looksBack(text, ecc, { dots, corners, logo: false }, scale), text, `${dots}/${corners} at ${ecc}, ${scale} px, ${text.slice(0, 12)}`);
});

test('with a logo in the middle (painted black, the worst it can be) it still reads back at H', () => {
  const texts = ['https://ewolution.cloud', 'https://example.com/a/longer/path?with=query&and=more', 'x'.repeat(400)];
  for (const text of texts)
    for (const dots of DOTS)
      for (const corners of CORNERS)
        for (const aspect of [1, 16 / 9, 0.6]) assert.equal(looksBack(text, 'H', { dots, corners, logo: true, aspect }, 5), text, `${dots}/${corners}, ${aspect}, ${text.slice(0, 12)}`);
});

test('the logo: at most 22 % of the width, centred on the middle module, half a module clear round it', () => {
  for (const text of ['hi', 'https://ewolution.cloud', 'x'.repeat(300), 'y'.repeat(1200)]) {
    const m = matrix(text, 'H');
    const n = m.size - 2 * QUIET;
    const { cols, rows, box } = logoArea(m);
    assert.deepEqual(cols, rows, 'a square for a square picture');
    assert.ok(box.w / n <= LOGO_MAX && box.w / n >= 0.15, `${box.w} of ${n}`);
    assert.equal((cols[0] + cols[1]) / 2, (m.size - 1) / 2, 'on the centre module');
    assert.equal(box.x, cols[0] + 0.5);
    assert.equal(box.w, cols[1] - cols[0], 'half a module either side');
    // Clear of the finders and the timing patterns.
    assert.ok(cols[0] > QUIET + 7 && cols[1] < m.size - QUIET - 8);
  }
  const m = matrix('https://ewolution.cloud', 'H');
  const wide = logoArea(m, 16 / 9);
  assert.equal(wide.box.w, logoArea(m).box.w, 'a wide picture as wide as a square one');
  assert.ok(wide.box.h < wide.box.w && wide.box.h >= wide.box.w / (16 / 9), 'and only as tall as it needs');
  const tall = logoArea(m, 0.5);
  assert.ok(tall.box.w < tall.box.h);
});

test('a logo clears its modules: none under its box, the rest as they were', () => {
  const m = matrix('https://ewolution.cloud/fundus', 'H');
  const { cols, rows } = logoArea(m);
  const { data, width } = raster(m, { dots: 'square', corners: 'square', logo: true }, 1);
  for (let y = 0; y < m.size; y++)
    for (let x = 0; x < m.size; x++) {
      const dark = data[(y * width + x) * 4] === 0;
      const under = x >= cols[0] && x <= cols[1] && y >= rows[0] && y <= rows[1];
      assert.equal(dark, under ? false : m.modules[y][x], `${x},${y}`);
    }
});

test('the alignment patterns sit where the standard puts them, every version', () => {
  for (let v = 1; v <= 40; v++) {
    const r = encode('x', { ecc: 'L', minVersion: v, maxVersion: v, border: QUIET });
    const centres = [];
    for (let y = 2; y < r.size - 2; y++)
      for (let x = 2; x < r.size - 2; x++) {
        let all = true;
        for (let dy = -2; dy <= 2 && all; dy++) for (let dx = -2; dx <= 2 && all; dx++) all = r.types[y + dy][x + dx] === 4;
        if (all) centres.push(`${x},${y}`);
      }
    const mine = alignments({ size: r.size, modules: r.data, version: v }).map(([x, y]) => `${x},${y}`);
    assert.deepEqual(mine.sort(), centres.sort(), `version ${v}`);
  }
});

test('the plain look is the plain file; a styled one curves, cuts its rings, and isn’t crisp', () => {
  const m = matrix('Fundus', 'Q');
  assert.equal(lookSvgFile(m, PLAIN), svgFile(m));
  assert.ok(squareEdges(PLAIN));
  const round = lookSvgFile(m, { dots: 'dots', corners: 'round', logo: false });
  assert.doesNotMatch(round, /crispEdges/);
  assert.match(round, /A3\.5 3\.5 0 0 1 /, 'the ring drawn clockwise');
  assert.match(round, /A2\.5 2\.5 0 0 0 /, 'its hole the other way, so a nonzero fill leaves it out');
  // Three finders: a ring, its hole and the eye each.
  assert.equal(shapes(m, { dots: 'square', corners: 'round', logo: false }).filter((s) => s.cut).length, 3);
  // Drawn from its shapes, the plain look is exactly the code's own pixels.
  assert.deepEqual(raster(m, PLAIN, 3).data, pixels(m, 3).data);
  assert.match(lookPath(m, PLAIN), /^M\d+ \d+h\d+v1h-\d+z/, 'its modules as runs, as before');
  const withLogo = lookSvgFile(m, { dots: 'rounded', corners: 'rounded', logo: true, aspect: 2 }, 'data:image/png;base64,AAAA');
  assert.match(withLogo, /xmlns:xlink="http:\/\/www\.w3\.org\/1999\/xlink"/);
  assert.match(withLogo, /<image xlink:href="data:image\/png;base64,AAAA" x="[\d.]+" y="[\d.]+" width="\d+" height="\d+" preserveAspectRatio="xMidYMid meet"\/>/);
});

test('what the code holds, for comparing a read-back: lone surrogates as U+FFFD', () => {
  assert.equal(wellFormed('a\ud800b'), 'a\ufffdb');
  assert.equal(wellFormed('ok 👋'), 'ok 👋');
});
