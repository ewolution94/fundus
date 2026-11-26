import { test } from 'node:test';
import assert from 'node:assert/strict';
import initSqlJs from 'sql.js';
import { quote, isSqlite, schema, page, run, toCsv, toJson, cell, sniffBlob, backup, duration, base64 } from '../../src/tools/sqlite/sqlite.ts';

const SQL = await initSqlJs();
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);

// A small shop in memory: a table with a rowid, one without, a view, an index and a trigger.
function shop() {
  const db = new SQL.Database();
  db.exec(`
    CREATE TABLE items (id INTEGER PRIMARY KEY, name TEXT NOT NULL, price REAL, picture BLOB);
    CREATE TABLE "odd ""name""" (code TEXT PRIMARY KEY, n INTEGER) WITHOUT ROWID;
    CREATE INDEX idx_items_price ON items (price);
    CREATE VIEW cheap AS SELECT name FROM items WHERE price < 5;
    CREATE TRIGGER items_name AFTER INSERT ON items BEGIN SELECT 1; END;
    INSERT INTO items (name, price, picture) VALUES ('pear', 3, NULL), ('fig', 9, NULL), ('apple', 3, NULL), ('kiwi', 1, NULL);
    INSERT INTO "odd ""name""" VALUES ('a', 1), ('b', 2);
  `);
  db.run('UPDATE items SET picture = ? WHERE name = ?', [PNG, 'fig']);
  return db;
}

const tick = () => {
  let t = 0;
  return () => (t += 2.5);
};

test('names are quoted for SQL, and a file is told by its first 16 bytes', () => {
  assert.equal(quote('items'), '"items"');
  assert.equal(quote('say "hi"'), '"say ""hi"""');
  const db = new SQL.Database();
  const bytes = db.export();
  db.close();
  assert.ok(isSqlite(bytes));
  assert.ok(!isSqlite(new TextEncoder().encode('SQLite format 2\0 and more')));
  assert.ok(!isSqlite(bytes.subarray(0, 10)));
});

test('the schema: tables, views, indexes and triggers in that order, rows counted, rowids known', () => {
  const db = shop();
  const things = schema(db);
  assert.deepEqual(
    things.map((t) => [t.type, t.name]),
    [['table', 'items'], ['table', 'odd "name"'], ['view', 'cheap'], ['index', 'idx_items_price'], ['trigger', 'items_name']],
  );
  const [items, odd, cheap, index] = things;
  assert.equal(items.rows, 4);
  assert.equal(items.rowid, true);
  assert.deepEqual(items.columns.map((c) => [c.name, c.type, c.pk, c.notNull]), [['id', 'INTEGER', true, false], ['name', 'TEXT', false, true], ['price', 'REAL', false, false], ['picture', 'BLOB', false, false]]);
  assert.equal(odd.rows, 2);
  assert.equal(odd.rowid, false, 'WITHOUT ROWID');
  assert.equal(cheap.rows, 3);
  assert.equal(cheap.rowid, false);
  assert.equal(index.table, 'items');
  assert.equal(index.rows, null);
  // SQLite's own objects stay out (the WITHOUT ROWID table's primary key makes an autoindex).
  assert.ok(!things.some((t) => t.name.startsWith('sqlite_')));
  // A view whose table is gone is listed, without a count.
  db.exec('DROP TABLE items');
  const broken = schema(db).find((t) => t.name === 'cheap');
  assert.equal(broken.rows, null);
  db.close();
});

test('a page of a table: sorted by a column, ties by the rowid, from an offset', () => {
  const db = shop();
  const p = (sort, desc, offset = 0, size = 100) => page(db, { name: 'items', offset, sort, desc, rowid: true }, size).rows.map((r) => r[1]);
  assert.deepEqual(p(null, false), ['pear', 'fig', 'apple', 'kiwi']);
  assert.deepEqual(p('price', false), ['kiwi', 'pear', 'apple', 'fig']);
  assert.deepEqual(p('price', true), ['fig', 'apple', 'pear', 'kiwi']);
  assert.deepEqual(p('name', false, 1, 2), ['fig', 'kiwi']);
  assert.deepEqual(page(db, { name: 'odd "name"', offset: 0, sort: 'n', desc: true, rowid: false }).rows, [['b', 2], ['a', 1]]);
  db.close();
});

test('SQL runs statement by statement: the last result shown, the rows changed counted', () => {
  const db = shop();
  const ran = run(db, "INSERT INTO items (name, price) VALUES ('plum', 2), ('lime', 4); UPDATE items SET price = price + 1 WHERE price < 3; SELECT name, price FROM items ORDER BY id;", tick());
  assert.equal(ran.error, null);
  assert.equal(ran.statements, 3);
  assert.equal(ran.changed, 4, 'two inserted, two changed');
  assert.deepEqual(ran.result.columns, ['name', 'price']);
  assert.equal(ran.result.total, 6);
  assert.deepEqual(ran.result.rows.at(-1), ['lime', 4]);
  assert.equal(ran.ms, 2.5);
  // Nothing that gives rows: no result, the changes still counted.
  const del = run(db, 'DELETE FROM items WHERE price > 8', tick());
  assert.equal(del.result, null);
  assert.equal(del.changed, 1);
  db.close();
});

test('an error stops the run and names its statement; what ran before it stays', () => {
  const db = shop();
  // A statement that doesn't compile.
  const one = run(db, "INSERT INTO items (name) VALUES ('date'); SELECT * FROM nowhere; DELETE FROM items;", tick());
  assert.match(one.error.message, /no such table: nowhere/);
  assert.equal(one.error.statement, 2);
  assert.equal(one.changed, 1);
  assert.equal(Number(db.exec('SELECT count(*) FROM items')[0].values[0][0]), 5, 'the DELETE never ran');
  // A statement that fails while it runs.
  db.exec('CREATE UNIQUE INDEX one_name ON items (name)');
  const two = run(db, "SELECT 1; SELECT 2; INSERT INTO items (name) VALUES ('fig');", tick());
  assert.match(two.error.message, /UNIQUE constraint failed/);
  assert.equal(two.error.statement, 3);
  assert.deepEqual(two.result.rows, [[2]]);
  db.close();
});

test('a long result: the first rows shown, more kept for the export, all counted', () => {
  const db = new SQL.Database();
  const ran = run(db, 'WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 30) SELECT i FROM n', tick(), 5, 12);
  assert.equal(ran.result.total, 30);
  assert.equal(ran.result.rows.length, 5);
  assert.equal(ran.kept.length, 12);
  assert.deepEqual(ran.kept.at(-1), [12]);
  db.close();
});

test('integers stay exact: within 2^53 as numbers, past it as BigInt', () => {
  const db = new SQL.Database();
  const ran = run(db, 'SELECT 42, 9007199254740993, -9007199254740993, 1.5', tick());
  assert.deepEqual(ran.result.rows[0], [42, 9007199254740993n, -9007199254740993n, 1.5]);
  db.close();
});

test('CSV and JSON: NULL empty, BLOBs in base64, big integers as their digits', () => {
  const rows = [
    [1, 'Leave at the door; "fragile"', null, 9007199254740993n],
    [2, 'plain', PNG, 3],
  ];
  const columns = ['id', 'note', 'picture', 'n'];
  assert.deepEqual(toCsv(columns, rows, ';').trimEnd().split('\n'), ['id;note;picture;n', '1;"Leave at the door; ""fragile""";;9007199254740993', `2;plain;${base64(PNG)};3`]);
  assert.equal(toCsv(columns, rows, ',').split('\n')[1], '1,"Leave at the door; ""fragile""",,9007199254740993');
  const json = toJson(columns, rows);
  assert.ok(json.includes('"n": 9007199254740993'), 'the digits, not a rounded number');
  assert.ok(json.endsWith('\n'));
  const back = JSON.parse(json);
  assert.equal(back[0].note, 'Leave at the door; "fragile"');
  assert.equal(back[0].picture, null);
  assert.equal(back[1].picture, 'iVBORw0KGgoAAAAN');
  assert.equal(toJson(['a'], []), '[]\n');
});

test('cells: NULL, numbers, long texts cut, BLOBs by size and kind', () => {
  assert.deepEqual(cell(null), { kind: 'null', text: 'NULL' });
  assert.deepEqual(cell(3.25), { kind: 'num', text: '3.25' });
  assert.deepEqual(cell(9007199254740993n), { kind: 'num', text: '9007199254740993' });
  assert.deepEqual(cell('x'.repeat(170), { blob: 'BLOB' }, 160), { kind: 'text', text: `${'x'.repeat(160)}…` });
  assert.deepEqual(cell(PNG, { blob: 'BLOB' }), { kind: 'blob', text: 'BLOB · 12 B · PNG' });
  assert.deepEqual(cell(new Uint8Array([1, 2, 3]), { blob: 'BLOB' }), { kind: 'blob', text: 'BLOB · 3 B' });
  assert.equal(sniffBlob(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), 'JPEG');
  assert.equal(sniffBlob(new TextEncoder().encode('%PDF-1.7')), 'PDF');
  assert.equal(sniffBlob(new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 ')), 'WebP');
  assert.equal(sniffBlob(new Uint8Array([0x50, 0x4b, 3, 4])), 'ZIP');
  assert.equal(sniffBlob(new Uint8Array()), null);
});

test('the whole database written out leaves it open as it was; not while a transaction is open', () => {
  const db = shop();
  db.exec("INSERT INTO items (name, price) VALUES ('quince', 6)");
  const bytes = backup(SQL, db);
  assert.ok(bytes instanceof Uint8Array && isSqlite(bytes));
  const copy = new SQL.Database(bytes);
  assert.equal(Number(copy.exec('SELECT count(*) FROM items')[0].values[0][0]), 5);
  assert.deepEqual(copy.exec('SELECT picture FROM items WHERE name = \'fig\'')[0].values[0][0], PNG);
  copy.close();
  assert.equal(Number(db.exec('SELECT count(*) FROM items')[0].values[0][0]), 5, 'still open');
  db.exec('BEGIN; DELETE FROM items;');
  assert.equal(backup(SQL, db), 'busy');
  db.exec('ROLLBACK');
  assert.ok(backup(SQL, db) instanceof Uint8Array);
  db.close();
});

test('durations read as people say them', () => {
  assert.equal(duration(0.01), '0.1 ms');
  assert.equal(duration(0.44), '0.4 ms');
  assert.equal(duration(12.4), '12 ms');
  assert.equal(duration(1340), '1.3 s');
});
