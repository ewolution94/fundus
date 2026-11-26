// Round 4's developer group (Open a database, Optimise an SVG, Colour scale, This browser, Test
// data): its sample files, all named dev-*. `node tests/fixtures/make.mjs --only dev`.
//
// - dev-shop.sqlite: a small shop made with sql.js: customers (250, names with umlauts and an
//   apostrophe), products (12, a PNG in a BLOB, a barcode past 2^53), orders (1,200), an empty
//   returns table, a table whose name has a space, a view and two indexes.
// - dev-not.sqlite: text that calls itself a database.
// - dev-messy.svg: what an editor saves: an XML declaration, comments, Inkscape's namespaces and
//   metadata, a <style> block, long decimals, unused ids and defs, a title and a description, a
//   size in millimetres, and one id a <use> needs.

import { writeFile } from 'node:fs/promises';
import initSqlJs from 'sql.js';

/** Small, fixed, good enough for sample rows: mulberry32. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST = ['Jürgen', 'Zoë', 'Anna', 'Mehmet', 'Sophie', 'Lukas', 'Ines', 'Björn', 'Chloé', 'Paul', 'Aylin', 'Ole', 'Grete', 'Tomás', 'Mia', 'Søren'];
const LAST = ['Größe', 'Müller', 'O’Brien', "O'Connor", 'Schmidt', 'Yılmaz', 'Weiß', 'Novak', 'Ångström', 'Becker', 'Krüger', 'Lange'];
const CITIES = ['Berlin', 'Hamburg', 'München', 'Köln', 'Düsseldorf', 'Leipzig', 'Nürnberg', 'Bremen'];
const PRODUCTS = ['Notebook A5', 'Pencil HB', 'Eraser', 'Ruler 30 cm', 'Stapler', 'Paper clips', 'Glue stick', 'Scissors', 'Sticky notes', 'Folder', 'Highlighter', 'Fountain pen'];

// A 2 × 2 PNG (red, green, blue, white), as bytes.
const PNG = Uint8Array.from(
  Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP4z8DAwMDAxMDAwMDAAAANBAEAwX0WxwAAAABJRU5ErkJggg==', 'base64'),
);

async function shop() {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  const random = rng(914);
  const pick = (list) => list[Math.floor(random() * list.length)];
  db.run(`
    CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE, city TEXT, joined TEXT);
    CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT NOT NULL, price REAL NOT NULL, barcode INTEGER, picture BLOB);
    CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers(id), product_id INTEGER NOT NULL REFERENCES products(id), quantity INTEGER NOT NULL, ordered_at TEXT NOT NULL, note TEXT);
    CREATE TABLE returns (id INTEGER PRIMARY KEY, order_id INTEGER REFERENCES orders(id), reason TEXT);
    CREATE TABLE "delivery notes" (id INTEGER PRIMARY KEY, "order" INTEGER, text TEXT);
    CREATE INDEX idx_orders_customer ON orders(customer_id);
    CREATE INDEX idx_orders_date ON orders(ordered_at DESC);
    CREATE VIEW order_totals AS
      SELECT c.id AS customer_id, c.name, COUNT(o.id) AS orders, ROUND(SUM(o.quantity * p.price), 2) AS total
      FROM customers c JOIN orders o ON o.customer_id = c.id JOIN products p ON p.id = o.product_id
      GROUP BY c.id;
  `);
  db.run('BEGIN');
  const c = db.prepare('INSERT INTO customers VALUES (?, ?, ?, ?, ?)');
  for (let i = 1; i <= 250; i++) {
    const first = pick(FIRST);
    const last = pick(LAST);
    const local = `${first}.${last}`.normalize('NFD').replace(/[^\w.]/g, '').toLowerCase();
    const day = String(1 + Math.floor(random() * 28)).padStart(2, '0');
    const month = String(1 + Math.floor(random() * 12)).padStart(2, '0');
    c.run([i, `${first} ${last}`, `${local}${i}@example.com`, pick(CITIES), `202${Math.floor(random() * 6)}-${month}-${day}`]);
  }
  c.free();
  const p = db.prepare('INSERT INTO products VALUES (?, ?, ?, ?, ?)');
  PRODUCTS.forEach((name, i) => p.run([i + 1, name, Math.round((0.5 + random() * 30) * 100) / 100, i === 0 ? 9007199254740993n : 4000000000000 + i, i % 3 === 2 ? null : PNG]));
  p.free();
  const o = db.prepare('INSERT INTO orders VALUES (?, ?, ?, ?, ?, ?)');
  for (let i = 1; i <= 1200; i++) {
    const at = new Date(Date.UTC(2025, 0, 1) + Math.floor(random() * 700 * 864e5)).toISOString().slice(0, 19).replace('T', ' ');
    o.run([i, 1 + Math.floor(random() * 250), 1 + Math.floor(random() * 12), 1 + Math.floor(random() * 5), at, random() < 0.1 ? 'Leave at the door; "fragile"' : null]);
  }
  o.free();
  db.run(`INSERT INTO "delivery notes" VALUES (1, 3, 'Neighbour, 2nd floor'), (2, 17, 'Ring twice')`);
  db.run('COMMIT');
  const bytes = db.export();
  db.close();
  return bytes;
}

const MESSY = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<!-- Created with Inkscape (http://www.inkscape.org/) -->
<!-- A sample for Fundus: everything an editor leaves behind. -->
<svg
   width="64.000001mm"
   height="64.000001mm"
   viewBox="0 0 64.000001 64.000001"
   version="1.1"
   id="svg5"
   inkscape:version="1.3.2 (091e20e, 2023-11-25)"
   sodipodi:docname="badge.svg"
   xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"
   xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"
   xmlns:xlink="http://www.w3.org/1999/xlink"
   xmlns="http://www.w3.org/2000/svg"
   xmlns:svg="http://www.w3.org/2000/svg"
   xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"
   xmlns:cc="http://creativecommons.org/ns#"
   xmlns:dc="http://purl.org/dc/elements/1.1/">
  <title id="title1">Fundus badge</title>
  <desc id="desc1">A yellow badge with two bars and a dot.</desc>
  <sodipodi:namedview
     id="namedview7"
     pagecolor="#ffffff"
     bordercolor="#000000"
     borderopacity="0.25"
     inkscape:showpageshadow="2"
     inkscape:pageopacity="0.0"
     inkscape:document-units="mm"
     inkscape:zoom="2.8284271"
     inkscape:cx="113.13708"
     inkscape:cy="113.13708" />
  <defs id="defs2">
    <style id="style1">
      .bar { fill: #121212; stroke: none; }
      .ground { fill: #FFE14A; }
    </style>
    <linearGradient id="unusedGradient" inkscape:collect="always">
      <stop style="stop-color:#ff0000;stop-opacity:1" offset="0" id="stop1" />
      <stop style="stop-color:#0000ff;stop-opacity:1" offset="1" id="stop2" />
    </linearGradient>
    <circle id="dot" cx="0" cy="0" r="3.0000000001" style="fill:rgb(18, 18, 18)" />
  </defs>
  <metadata id="metadata5">
    <rdf:RDF>
      <cc:Work rdf:about="">
        <dc:format>image/svg+xml</dc:format>
        <dc:title>Fundus badge</dc:title>
      </cc:Work>
    </rdf:RDF>
  </metadata>
  <g inkscape:label="Layer 1" inkscape:groupmode="layer" id="layer1" transform="translate(0.000000, 0.000000)">
    <g id="g123">
      <rect class="ground" id="rect1" width="64.000001" height="64.000001" x="0" y="0" rx="12.000000000" ry="12.000000000" />
    </g>
    <!-- the two bars -->
    <path class="bar" id="path1" d="M 16.000000,20.000000 L 48.000000,20.000000 L 48.000000,28.000000 L 16.000000,28.000000 Z" />
    <path class="bar" id="path2" d="M 16.000000,34.000000 L 40.000000,34.000000 L 40.000000,42.000000 L 16.000000,42.000000 Z" />
    <use xlink:href="#dot" x="46.123456789" y="46.987654321" id="use1" />
    <text id="text1" x="0" y="0" style="display:none">hidden</text>
  </g>
</svg>
`;

export default async ({ out, p }) => {
  await writeFile(p('dev-shop.sqlite'), await shop());
  await writeFile(p('dev-not.sqlite'), 'This is a text file that only calls itself a database.\n');
  await writeFile(p('dev-messy.svg'), MESSY);
  console.log(`dev: dev-shop.sqlite, dev-not.sqlite, dev-messy.svg in ${out}`);
};
